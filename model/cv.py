"""Choose the stage-3 fine-tuning length by leave-one-year-out cross-validation.

    uv run python cv.py                 (runs the folds, resumable, then writes outputs/cv_epochs.json)
    uv run python cv.py --summarise     (only re-reads outputs/cv/*/log.csv)

For every strategy (scratch, 1->3, 1->2->3) and local-data fraction, train.py is run
once per held-out year (2011-2014; 2010 has only half a year) with seed 0: the local
observations of that year are removed from training and its loss is logged after
every epoch. The epoch count with the lowest loss averaged over the folds is the
one the final models train for (train.py --stop-at). The test years 2015-16 are never
used. 2014 is the ordinary validation year, so its fold is the original setup.
"""
import argparse
import json
import subprocess

import pandas as pd

from wx import OUTS

FOLDS = [2011, 2012, 2013, 2014]
FRACTIONS = [0.1, 0.25, 0.5, 1.0]
STRATS = {"scratch": None, "s13": "outputs/runs/s1/best.pt", "s123": "outputs/runs/s12/best.pt"}
SCHEDULE = 25                            # OneCycle length in epochs, as in train.py's stage-3 default
MAX_EP = {"scratch": 25, "s13": 15, "s123": 15}  # epochs logged per fold


def run_id(k, f, y):
    return f"{k}_f{f}_y{y}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--summarise", action="store_true")
    a = ap.parse_args()
    if not a.summarise:
        for f in FRACTIONS:
            for k, init in STRATS.items():
                for y in FOLDS:
                    rid = run_id(k, f, y)
                    if (OUTS / "cv" / rid / "log.csv").exists():
                        continue
                    cmd = ["python", "-W", "ignore", "train.py", "--stage", "3", "--run-id", rid,
                           "--fraction", str(f), "--seed", "0", "--epochs", str(SCHEDULE),
                           "--stop-at", str(MAX_EP[k]), "--cv-year", str(y)] + (["--init", init] if init else [])
                    print("===", rid, flush=True)
                    subprocess.run(cmd, check=True)
    out, curves = {}, {}
    for k in STRATS:
        for f in FRACTIONS:
            logs = [pd.read_csv(OUTS / "cv" / run_id(k, f, y) / "log.csv").set_index("epoch").val_loss for y in FOLDS]
            c = pd.concat(logs, axis=1, keys=FOLDS)
            mean = c.mean(1)
            best = int(mean.idxmin())
            out[f"{k}_f{f}"] = best
            curves[f"{k}_f{f}"] = {"mean": mean.round(4).tolist(), "by_fold": {y: c[y].round(4).tolist() for y in FOLDS},
                                   "fold_best": {y: int(c[y].idxmin()) for y in FOLDS}}
            print(f"{k:8s} f{f:<5} best epoch {best:2d}  mean val {mean.min():.4f}  per-fold best "
                  + " ".join(f"{y}:{int(c[y].idxmin())}" for y in FOLDS), flush=True)
    (OUTS / "cv_epochs.json").write_text(json.dumps({"schedule": SCHEDULE, "folds": FOLDS, "epochs": out,
                                                     "curves": curves}, indent=1))


if __name__ == "__main__":
    main()
