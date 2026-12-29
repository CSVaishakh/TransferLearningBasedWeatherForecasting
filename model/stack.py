"""Idea 1: combine forecasts. For every GNN arm of improve.sh, a weighted average of
  the GNN (mean of its seeds' predictions), XGBoost (mean of seeds; xgboost_x for arms trained
  on the extra years) and persistence_last (the latest SJCET reading),
with one set of weights per lead day and temperature target (tmax, tmin, tmean, td).

    WX_OUTS=outputs_v2 uv run python stack.py      (improve.sh runs it)

Weights are non-negative, sum to 1, and are fitted on the validation year 2014 only, by a grid
search over the simplex (step 0.02) minimising squared error; the test periods are never used.
Where persistence has no reading, the other members' weights are rescaled to sum to 1. Rain is
not stacked: the GNN's rain forecast is kept. Writes outputs_v2/stack/<arm>stack_f1.0_s0.npz
(the baselines' npz layout: pred/obs/issued, *_test2) and outputs_v2/stack.json.
"""
import json
from itertools import product

import numpy as np
import pandas as pd

from wx import H, NREG, OUTS, RAIN, metrics

ARMS = ["base_", "gate_", "frz_", "ext_", "gate_frz_", "gate_ext_", "frz_ext_", "gate_frz_ext_"]
TEMPS = [j for j in range(NREG) if j != RAIN]
STEP = 0.02
GRID = np.array([(a, b, 1 - a - b) for a, b in product(np.arange(0, 1 + 1e-9, STEP), repeat=2)
                 if a + b <= 1 + 1e-9])


def seed_mean(files, split):
    """Mean prediction over seeds for split 'val' / 'test' / 'test2': pred, obs, issued."""
    sfx = {"val": "_val", "test": "", "test2": "_test2"}[split]
    zs = [np.load(f, allow_pickle=True) for f in files]
    return (np.mean([z[f"pred{sfx}"] for z in zs], 0).astype(float), zs[0][f"obs{sfx}"].astype(float),
            zs[0][f"issued{sfx}"])


def gnn(tag, split):
    name = {"val": "local_val_pred.npz", "test": "local_test_pred.npz", "test2": "local_test2_pred.npz"}[split]
    files = sorted((OUTS / "runs").glob(f"{tag}s13_f1.0_s*/{name}"))
    zs = [np.load(f, allow_pickle=True) for f in files]
    if not zs:
        raise SystemExit(f"no {name} for arm {tag}")
    return np.mean([z["pred"] for z in zs], 0).astype(float), zs[0]["obs"].astype(float), zs[0]["issued"]


def aligned(split, tag):
    """members [3, n, H, NREG] on the GNN's days (NaN where a member has none), obs, issued."""
    g, obs, issued = gnn(tag, split)
    xg_name = "xgboost_x" if "ext" in tag else "xgboost"
    out = [g]
    for name in (xg_name, "persistence_last"):
        p, _, iss = seed_mean(sorted((OUTS / "baselines").glob(f"{name}_f1.0_s*.npz")), split)
        pos = pd.Index(iss).get_indexer(issued)
        arr = np.full_like(g, np.nan)
        arr[pos >= 0] = p[pos[pos >= 0]]
        out.append(arr)
    return np.stack(out), obs, issued


def fit(members, obs):
    """weights [H, NREG, 3]; rain keeps the GNN alone."""
    W = np.zeros((H, NREG, 3))
    W[..., 0] = 1.0
    for d, j in product(range(H), TEMPS):
        m, y = members[:, :, d, j], obs[:, d, j]
        ok = ~np.isnan(y) & ~np.isnan(m).any(0)
        sse = ((GRID @ m[:, ok] - y[ok]) ** 2).sum(1)
        W[d, j] = GRID[np.argmin(sse)]
    return W


def apply(W, members):
    m = np.nan_to_num(members)
    have = ~np.isnan(members)                                    # [3, n, H, NREG]
    w = W.transpose(2, 0, 1)[:, None] * have                     # [3, n, H, NREG]
    return (w * m).sum(0) / np.where(w.sum(0) > 0, w.sum(0), np.nan)


def main():
    (OUTS / "stack").mkdir(exist_ok=True)
    report = {"step": STEP, "fitted_on": "val (2014)", "arms": {}}
    for tag in ARMS:
        if not list((OUTS / "runs").glob(f"{tag}s13_f1.0_s*/local_val_pred.npz")):
            continue
        mv, ov, _ = aligned("val", tag)
        W = fit(mv, ov)
        z, entry = {}, {"weights_gnn_xgb_persist": {
            n: W[:, j].round(2).tolist() for n, j in zip(["tmax", "tmin", "tmean", "td"], TEMPS)}}
        for split, sfx in (("test", ""), ("test2", "_test2")):
            try:
                ms, os_, iss = aligned(split, tag)
            except (FileNotFoundError, KeyError, SystemExit):
                continue
            p = apply(W, ms)
            z[f"pred{sfx}"], z[f"obs{sfx}"], z[f"issued{sfx}"] = p.astype(np.float32), os_.astype(np.float32), iss
            entry[f"metrics_by_lead{sfx}"] = [metrics(p[:, d], os_[:, d]) for d in range(H)]
        np.savez_compressed(OUTS / "stack" / f"{tag}stack_f1.0_s0.npz", **z)
        report["arms"][tag] = entry
        m1 = entry["metrics_by_lead"][0]
        print(f"{tag:15s} stack  d1 tmax {m1['tmax_c']['rmse']:.2f} tmin {m1['tmin_c']['rmse']:.2f} | "
              f"weights d1 tmax {W[0, 0].round(2).tolist()} tmin {W[0, 1].round(2).tolist()}", flush=True)
    (OUTS / "stack.json").write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
