"""Baselines for the local station, on the same test days and training months as the GNN.

    uv run python baselines.py [--fractions 0.1 0.25 0.5 1.0] [--seeds 0 1 2]

persistence    day t+d = today (observed at the station); only on days with a reading today
persistence_last  day t+d = the station's latest reading at most 7 days old, so weekends and
               holidays are covered too and it is scored on (almost) every test day
climatology    day-of-year mean of the station's training months, smoothed +-15 days
reanalysis     NASA POWER value at the nearest grid node on the target day (not a forecast:
               shows how far gridded reanalysis is from the station)
xgboost        station's last 7 days + nearest grid node's last 7 days + day of year, one model per lead day
xgboost_x, climatology_x (--extra-local A:B)  the same, also fitted on the local months in A..B
Writes outputs/baselines.json (one entry per model / fraction / seed, metrics per lead day) and
outputs/baselines/<model>_f<fraction>_s<seed>.npz with the per-day predictions, in the format of
outputs/runs/*/local_test_pred.npz (for analysis.py).
"""
import argparse
import json

import numpy as np
import pandas as pd
import xgboost as xgb

from train import days_for, stage_setup
from wx import CFG, H, K, NREG, OUTS, RAIN, Data, metrics


def physical(D):
    """[T, N, NREG] targets in physical units, NaN where missing."""
    out = np.stack([D.Xn[:, :, j] * D.std[j] + D.mean[j] for j in D.ti], -1)
    out[~D.mask[:, :, D.ti]] = np.nan
    out[..., RAIN] = D.rain_raw
    return out


def all_vars(D, n):
    """[T, V] physical values of every variable at node n (rain as log1p), NaN where missing."""
    v = D.Xn[:, n] * D.std + D.mean
    v[~D.mask[:, n]] = np.nan
    return v


def climatology(P, dates, train_days, test_t):
    doy = dates.dayofyear.to_numpy()
    clim = np.full((367, P.shape[-1]), np.nan)
    for d in range(1, 367):
        dist = np.minimum(np.abs(doy[train_days] - d), 366 - np.abs(doy[train_days] - d))
        clim[d] = np.nanmean(P[train_days][dist <= 15], axis=0)
    return clim[doy[test_t + 1]]


def features(D, ts, loc, near):
    win = ts[:, None] + np.arange(-K + 1, 1)[None]
    a = all_vars(D, loc)[win][:, :, :5].reshape(len(ts), -1)     # tmax tmin tmean td rain(log1p)
    b = all_vars(D, near)[win].reshape(len(ts), -1)
    return np.concatenate([a, b, D.doy[ts + 1]], 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fractions", type=float, nargs="+", default=[0.1, 0.25, 0.5, 1.0])
    ap.add_argument("--seeds", type=int, nargs="+", default=[0, 1, 2])
    ap.add_argument("--extra-local", default=None,
                    help="A:B: also fit xgboost/climatology with the local months in A..B (saved as xgboost_x, climatology_x, fraction 1.0)")
    a = ap.parse_args()
    D = Data()
    loc = D.local
    fine = np.flatnonzero(D.is_power)
    d = np.hypot(D.nodes.lat[fine] - D.nodes.lat[loc], D.nodes.lon[fine] - D.nodes.lon[loc])
    near = int(fine[np.argmin(d.to_numpy())])
    P = physical(D)
    vis_all, w3, _, _ = stage_setup(D, 3, 1.0, 0)
    # test = the reported period; val (2014) is used only to fit stacking weights (stack.py); test2 if configured
    sets = {"test": days_for(D, "test", vis_all, w3), "val": days_for(D, "val", vis_all, w3)}
    if "test2" in CFG["splits"]:
        t2 = days_for(D, "test2", vis_all, w3)
        if len(t2):
            sets["test2"] = t2
    leads = range(1, H + 1)

    rows = []
    pred_dir = OUTS / "baselines"
    pred_dir.mkdir(parents=True, exist_ok=True)

    def add(name, frac, seed, fn):
        """fn(ts) -> one [len(ts), NREG] array per lead day. `metrics` = test, lead day 1."""
        z, row = {}, {"model": name, "local_fraction": frac, "seed": seed}
        for s, ts in sets.items():
            preds = fn(ts)
            sfx = "" if s == "test" else f"_{s}"
            z[f"issued{sfx}"] = D.dates[ts].strftime("%Y-%m-%d").to_numpy()
            z[f"pred{sfx}"] = np.stack(preds, 1).astype(np.float32)
            z[f"obs{sfx}"] = np.stack([P[ts + d, loc] for d in leads], 1).astype(np.float32)
            if s == "test":
                z["dates"] = D.dates[ts + 1].strftime("%Y-%m-%d").to_numpy()
            if s != "val":
                row[f"metrics_by_lead{sfx}"] = [metrics(p, P[ts + d, loc]) for d, p in zip(leads, preds)]
        row["metrics"] = row["metrics_by_lead"][0]
        np.savez_compressed(pred_dir / f"{name}_f{frac}_s{seed}.npz", **z)
        rows.append(row)
        print(f"{name:14s} f={frac:<5} s={seed}  " + "  ".join(
            f"d{d}: tmax {m['tmax_c']['rmse']:.2f} tmin {m['tmin_c']['rmse']:.2f}"
            for d, m in zip(leads, row["metrics_by_lead"])), flush=True)

    add("persistence", 1.0, 0, lambda ts: [P[ts, loc] for d in leads])
    last = pd.DataFrame(P[:, loc]).ffill(limit=7).to_numpy()  # latest reading, at most 7 days old
    add("persistence_last", 1.0, 0, lambda ts: [last[ts] for d in leads])
    add("reanalysis", 1.0, 0, lambda ts: [P[ts + d, near] for d in leads])

    def fit(vis, seed, extra=None):
        a_, b_ = (pd.Timestamp(s) for s in CFG["splits"]["train"])
        in_train = (D.dates >= a_) & (D.dates <= b_)
        tr_all = days_for(D, "train", vis, w3)
        if extra:
            ea, eb = (pd.Timestamp(s) for s in extra.split(":"))
            in_train |= (D.dates >= ea) & (D.dates <= eb)
            tr_all = np.union1d(tr_all, days_for(D, None, vis, w3, period=extra))
        train_days = np.flatnonzero(vis[:, loc] & np.asarray(in_train))
        clim = lambda ts: [climatology(P[:, loc], D.dates, train_days, ts + d - 1) for d in leads]
        models = {}
        for d in leads:  # one model per lead day and target
            tr = tr_all[vis[tr_all + d, loc]]
            Xtr = features(D, tr, loc, near)
            for j in range(NREG):
                y = P[tr + d, loc, j]
                y = np.log1p(y) if j == RAIN else y
                ok = ~np.isnan(y)
                m = xgb.XGBRegressor(n_estimators=300, max_depth=5, learning_rate=0.05, subsample=0.8,
                                     colsample_bytree=0.8, random_state=seed, n_jobs=8)
                models[d, j] = m.fit(Xtr[ok], y[ok])

        def xg(ts):
            X = features(D, ts, loc, near)
            out = []
            for d in leads:
                pred = np.full((len(ts), NREG), np.nan)
                for j in range(NREG):
                    p = models[d, j].predict(X)
                    pred[:, j] = np.clip(np.expm1(p), 0, None) if j == RAIN else p
                out.append(pred)
            return out
        return clim, xg

    for frac in a.fractions:
        for seed in a.seeds:  # at 100% the months are fixed; the seed varies XGBoost's subsampling
            vis, _, _, _ = stage_setup(D, 3, frac, seed)
            clim, xg = fit(vis, seed)
            add("climatology", frac, seed, clim)
            add("xgboost", frac, seed, xg)
    if a.extra_local:
        for seed in a.seeds:
            vis, _, _, _ = stage_setup(D, 3, 1.0, seed, extra=a.extra_local)
            clim, xg = fit(vis, seed, a.extra_local)
            add("climatology_x", 1.0, seed, clim)
            add("xgboost_x", 1.0, seed, xg)
    (OUTS / "baselines.json").write_text(json.dumps(rows, indent=1))


if __name__ == "__main__":
    main()
