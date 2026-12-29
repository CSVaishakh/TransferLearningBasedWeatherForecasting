"""Summarise the improvement experiments (improve.sh) into outputs_v2/improve.json and print tables.

    WX_OUTS=outputs_v2 uv run python improve_report.py

Selection rule, fixed before any test score was looked at: the recommended GNN arm is the one
with the lowest cross-validated loss (cv_epochs.json: the minimum of the fold-mean validation
loss over 2011-2014). Its stack (stack.py, weights from 2014) is the recommended combined
forecast. Test scores (2015-2016, test2 2021-01..2022-06) are reported for every arm, but never
used to choose.

Scores: RMSE (degC) per lead day, the mean over seeds of each seed's RMSE (as in the paper);
"seed_ensemble" scores the mean of the seeds' predictions instead. Tests use each day's squared
error averaged over seeds (analysis.py's convention): a moving-block bootstrap 95% interval of the
RMSE difference and a Diebold-Mariano p-value, on the days both forecasts cover.
"""
import json

import numpy as np
import pandas as pd

from analysis import BLOCK, block_boot, dm_test
from stack import ARMS
from wx import H, OUTS

VARS = {"tmax_c": 0, "tmin_c": 1}
BASES = ["persistence", "persistence_last", "climatology", "xgboost", "climatology_x", "xgboost_x"]


def gnn_days(tag, split):
    """per-seed predictions [n, S, H, NREG], obs [n, H, NREG], issued."""
    name = {"test": "local_test_pred.npz", "test2": "local_test2_pred.npz"}[split]
    zs = [np.load(f, allow_pickle=True) for f in sorted((OUTS / "runs").glob(f"{tag}s13_f1.0_s*/{name}"))]
    return np.stack([z["pred"] for z in zs], 1).astype(float), zs[0]["obs"].astype(float), zs[0]["issued"]


def base_days(name, split):
    sfx = "" if split == "test" else "_" + split
    zs = [np.load(f, allow_pickle=True) for f in sorted((OUTS / "baselines").glob(f"{name}_f1.0_s*.npz"))]
    return np.stack([z["pred" + sfx] for z in zs], 1).astype(float), zs[0]["obs" + sfx].astype(float), zs[0]["issued" + sfx]


def stack_days(tag, split):
    sfx = "" if split == "test" else "_" + split
    z = np.load(OUTS / "stack" / f"{tag}stack_f1.0_s0.npz", allow_pickle=True)
    return z["pred" + sfx][:, None].astype(float), z["obs" + sfx].astype(float), z["issued" + sfx]


def rmse_by_lead(pred, obs):
    """mean over seeds of each seed's RMSE, per lead day: {var: [H]}."""
    out = {}
    for v, j in VARS.items():
        r = []
        for d in range(H):
            per_seed = []
            for s in range(pred.shape[1]):
                e = pred[:, s, d, j] - obs[:, d, j]
                e = e[~np.isnan(e)]
                per_seed.append(np.sqrt((e ** 2).mean()))
            r.append(round(float(np.mean(per_seed)), 3))
        out[v] = r
    return out


def compare(a, b, rng):
    """a, b: (pred, obs, issued). Lead-day tests of RMSE(a) - RMSE(b) on common days."""
    (pa, oa, ia), (pb, _, ib) = a, b
    common = np.intersect1d(ia, ib)
    xa, xb = pd.Index(ia).get_indexer(common), pd.Index(ib).get_indexer(common)
    out = {}
    for v, j in VARS.items():
        rows = []
        for d in range(H):
            sa = ((pa[xa, :, d, j] - oa[xa, d, j][:, None]) ** 2).mean(1)
            sb = ((pb[xb, :, d, j] - oa[xa, d, j][:, None]) ** 2).mean(1)
            ok = ~np.isnan(sa) & ~np.isnan(sb)
            sa, sb = sa[ok], sb[ok]
            stat, p = dm_test(sa - sb, BLOCK - 1)
            rows.append({"lead": d + 1, "n": int(ok.sum()), "rmse_a": round(float(np.sqrt(sa.mean())), 3),
                         "rmse_b": round(float(np.sqrt(sb.mean())), 3),
                         "ci95": [round(x, 3) for x in block_boot(sa, sb, rng)], "dm_p": round(p, 4)})
        out[v] = rows
    return out


def main():
    cv = json.loads((OUTS / "cv_epochs.json").read_text())
    rng = np.random.default_rng(0)
    res = {"selection": "lowest CV loss (2011-2014 folds); test periods never used to choose", "arms": {},
           "baselines": {}, "stacks": {}, "tests": {}}
    for tag in ARMS:
        key = f"{tag}s13_f1.0"
        if key not in cv["epochs"] or not list((OUTS / "runs").glob(f"{tag}s13_f1.0_s*/result.json")):
            continue
        e = {"cv_epochs": cv["epochs"][key], "cv_loss": round(float(min(cv["curves"][key]["mean"])), 4)}
        for split in ("test", "test2"):
            p, o, _ = gnn_days(tag, split)
            e[split] = rmse_by_lead(p, o)
            e[split + "_seed_ensemble"] = rmse_by_lead(p.mean(1, keepdims=True), o)
        res["arms"][tag] = e
    for name in BASES:
        if not list((OUTS / "baselines").glob(f"{name}_f1.0_s*.npz")):
            continue
        res["baselines"][name] = {s: rmse_by_lead(*base_days(name, s)[:2]) for s in ("test", "test2")}
    for tag in res["arms"]:
        if (OUTS / "stack" / f"{tag}stack_f1.0_s0.npz").exists():
            res["stacks"][tag] = {s: rmse_by_lead(*stack_days(tag, s)[:2]) for s in ("test", "test2")}

    best = min(res["arms"], key=lambda t: res["arms"][t]["cv_loss"])
    res["recommended_arm"] = best
    for split in ("test", "test2"):
        g, ref = gnn_days(best, split), gnn_days("base_", split)
        t = {f"{best} vs base_": compare(g, ref, rng)}
        if best in res["stacks"]:
            st = stack_days(best, split)
            t[f"{best}stack vs base_"] = compare(st, ref, rng)
            t[f"{best}stack vs xgboost"] = compare(st, base_days("xgboost_x" if "ext" in best else "xgboost", split), rng)
            t[f"{best}stack vs persistence_last"] = compare(st, base_days("persistence_last", split), rng)
            t[f"{best}stack vs persistence (days with a reading today)"] = compare(st, base_days("persistence", split), rng)
        t[f"{best} vs persistence_last"] = compare(g, base_days("persistence_last", split), rng)
        res["tests"][split] = t
    (OUTS / "improve.json").write_text(json.dumps(res, indent=1))

    fmt = lambda r: " ".join(f"{a:.2f}/{b:.2f}" for a, b in zip(r["tmax_c"], r["tmin_c"]))
    for split in ("test", "test2"):
        print(f"\n## {split}: RMSE tmax/tmin by lead day 1..{H}")
        for tag, e in sorted(res["arms"].items(), key=lambda kv: kv[1]["cv_loss"]):
            print(f"GNN {tag:15s} cv {e['cv_loss']:.4f} ep {e['cv_epochs']:2d} | {fmt(e[split])}")
        for tag, e in res["stacks"].items():
            print(f"stack {tag:13s}                 | {fmt(e[split])}")
        for name, e in res["baselines"].items():
            print(f"{name:19s}                 | {fmt(e[split])}")
    print(f"\nrecommended (lowest CV loss): {best}")


if __name__ == "__main__":
    main()
