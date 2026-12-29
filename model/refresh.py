"""Keep the live forecast up to date, and retrain its model on the newest data once a month.

    uv run python refresh.py                 # what the timer runs every day
    uv run python refresh.py --retrain       # retrain now, even if it is not due
    uv run python refresh.py --no-retrain    # only data and forecast
    uv run python refresh.py --status        # data, model in use, last comparisons

1. update_data.py fetches the newest NASA POWER and NOAA days (minutes).
2. live.py makes the forecast shown in the app (about a minute).
3. If the last retraining is `live.retrain_days` old: rebuild the dataset with the new days, continue
   training stage 2 (region + NOAA stations) from the model in use, and fine-tune stage 3 on SJCET.
4. The new model is compared with the one in use on months that neither was trained on
   (score_live.py). It replaces it only if it is better for the region and not worse at SJCET.
   Otherwise the old model stays. Either way the result is added to outputs_live/history.jsonl.

New data does not guarantee a better model; step 4 is what stops a worse one from being used.
Everything is written to raw/recent/, processed_live/ and outputs_live/. The published experiment
(processed/, outputs/runs, metrics.json) is not touched, except outputs/forecasts/live.json.
An interrupted retraining continues at the next run. install_timer.sh runs this file daily.
"""
import argparse
import fcntl
import json
import os
import pathlib
import shutil
import subprocess
import sys
from datetime import date, datetime

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "outputs_live"
CHAMPION = OUT / "champion"               # regional.pt, local.pt, info.json: the model in use
STATE, HISTORY = OUT / "state.json", OUT / "history.jsonl"
PUBLISHED = {"regional": HERE / "outputs/runs/s12/best.pt", "local": HERE / "outputs/runs/s123_f1.0_s0/best.pt"}


def hold_lock():
    """Only one refresh or live forecast at a time. Released when the process ends, however it ends."""
    if os.environ.get("WX_LOCKED"):       # started by refresh.py, which holds it
        return None
    OUT.mkdir(exist_ok=True)
    f = open(OUT / ".lock", "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("the automatic update is running (it may be training the model): try again later")
    return f


def say(msg):
    print(f"[{datetime.now():%Y-%m-%d %H:%M}] {msg}", flush=True)


def run(script, *args, live_dirs=True):
    env = {**os.environ, "WX_LOCKED": "1"}
    if live_dirs:
        env |= {"WX_PROC": "processed_live", "WX_OUTS": "outputs_live"}
    say(" ".join([script, *map(str, args)]))
    subprocess.run([sys.executable, "-W", "ignore", script, *map(str, args)], cwd=HERE, env=env, check=True)


def read(path, default):
    return json.loads(path.read_text()) if path.exists() else default


def write(path, obj):
    tmp = path.with_suffix(".part")
    tmp.write_text(json.dumps(obj, indent=1))
    tmp.rename(path)


def set_champion(files, info):
    """Swap the whole folder, so a crash never leaves half of two models."""
    new, old = OUT / "champion_new", OUT / "champion_old"
    shutil.rmtree(new, ignore_errors=True)
    new.mkdir(parents=True)
    for name, src in files.items():
        shutil.copy2(src, new / f"{name}.pt")
    write(new / "info.json", info)
    shutil.rmtree(old, ignore_errors=True)
    if CHAMPION.exists():
        CHAMPION.rename(old)              # kept: the previous model
    new.rename(CHAMPION)


def better(cand, champ, best_local, tol):
    """(accept, reason). best_local: lowest SJCET loss of any accepted model, so that the tolerance
    cannot add up month after month."""
    if cand["regional"]["loss"] >= champ["regional"]["loss"]:
        return False, "not better for the region"
    if cand["local"]["loss"] > best_local * (1 + tol):
        return False, "worse at SJCET"
    return True, "better for the region and not worse at SJCET"


def retrain(cfg, state):
    if not CHAMPION.exists():
        for f in PUBLISHED.values():
            if not f.exists():
                raise SystemExit(f"missing {f}: train stages 1-3 first (run_all.sh)")
        set_champion(PUBLISHED, {"id": "s123_f1.0_s0", "since": None})
    # the checkpoints only make sense with the normalisation they were trained with
    (HERE / "processed_live").mkdir(exist_ok=True)
    shutil.copy2(HERE / "processed/norm.json", HERE / "processed_live/norm.json")

    rid = state.get("pending")
    if not rid:
        rid = state["pending"] = f"live_{date.today():%Y%m%d}"
        run("data/build_dataset.py", "--recent")
        write(STATE, state)
    reg, loc = f"{rid}_regional", f"{rid}_local"
    runs = OUT / "runs"
    if not (runs / reg / "result.json").exists():
        n = cfg["regional_epochs"]
        run("train.py", "--stage", 2, "--live", "--run-id", reg, "--init", CHAMPION / "regional.pt", "--epochs", n, "--stop-at", n)
    if not (runs / loc / "result.json").exists():
        run("train.py", "--stage", 3, "--live", "--run-id", loc, "--init", runs / reg / "best.pt",
            "--epochs", 25, "--stop-at", cfg["local_epochs"])

    files = {"regional": runs / reg / "best.pt", "local": runs / loc / "best.pt"}
    run("score_live.py", "--out", "scores.json", f"champion={CHAMPION / 'regional.pt'},{CHAMPION / 'local.pt'}",
        f"candidate={files['regional']},{files['local']}")
    s = read(OUT / "scores.json", None)
    champ, cand = s["champion"], s["candidate"]
    current = read(CHAMPION / "info.json", {})
    best = min(champ["local"]["loss"], state.get("best_local", float("inf")))
    ok, why = better(cand, champ, best, cfg["local_tolerance"])
    data = read(HERE / "raw/recent/status.json", {})
    rec = {"date": date.today().isoformat(), "candidate": rid, "champion": current.get("id"), "accepted": ok,
           "reason": why, "data_through": data.get("power_through"), "scores": s}
    with open(HISTORY, "a") as f:
        f.write(json.dumps(rec) + "\n")
    state["best_local"] = min(best, cand["local"]["loss"]) if ok else best
    if ok:
        set_champion(files, {"id": rid, "since": rec["date"], "data_through": rec["data_through"], "scores": cand})
    state.pop("pending")
    state["last_retrain"] = rec["date"]
    write(STATE, state)
    say(f"{rid} {'ACCEPTED' if ok else 'REJECTED'}: {why}")
    return ok


def due(cfg, state):
    last = state.get("last_retrain")
    return bool(state.get("pending")) or not last or (date.today() - date.fromisoformat(last)).days >= cfg["retrain_days"]


def show_status(cfg, state):
    print("data:", json.dumps(read(HERE / "raw/recent/status.json", "not downloaded yet"), indent=1))
    info = read(CHAMPION / "info.json", {"id": "s123_f1.0_s0 (published)"})
    print(f"model in use: {info['id']}" + (f", since {info['since']}" if info.get("since") else ""))
    print(f"last retraining: {state.get('last_retrain', 'never')}; due: {due(cfg, state)}")
    for line in HISTORY.read_text().splitlines()[-6:] if HISTORY.exists() else []:
        r = json.loads(line)
        c, n = r["scores"]["champion"], r["scores"]["candidate"]
        print(f"  {r['candidate']} vs {r['champion']}: {'accepted' if r['accepted'] else 'rejected'} ({r['reason']}); "
              f"region loss {c['regional']['loss']:.4f} -> {n['regional']['loss']:.4f}, "
              f"SJCET {c['local']['loss']:.4f} -> {n['local']['loss']:.4f}")


def main():
    import yaml
    ap = argparse.ArgumentParser()
    ap.add_argument("--retrain", action="store_true")
    ap.add_argument("--no-retrain", action="store_true")
    ap.add_argument("--status", action="store_true")
    a = ap.parse_args()
    cfg = yaml.safe_load((HERE / "config.yaml").read_text())["live"]
    state = read(STATE, {})
    if a.status:
        return show_status(cfg, state)
    lock = hold_lock()  # noqa: F841  held until exit
    errors = []
    try:
        run("update_data.py")
    except subprocess.CalledProcessError:
        errors.append("update_data.py")   # offline or NASA down: no retraining on incomplete data
    forecast = lambda: run("live.py", live_dirs=False)
    try:
        forecast()
    except subprocess.CalledProcessError:
        errors.append("live.py")
    if not errors and not a.no_retrain and (a.retrain or due(cfg, state)):
        if retrain(cfg, state):
            forecast()
    if errors:
        raise SystemExit(f"failed: {', '.join(errors)} (the last good forecast and model are kept)")
    say("done")


if __name__ == "__main__":
    main()
