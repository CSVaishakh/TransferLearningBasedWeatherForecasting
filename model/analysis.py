"""Robustness analysis of the full-data results: common test days, skill scores, seed spread,
significance, and the effect of the stuck maximum thermometer.

    uv run python analysis.py            (after train.py runs and baselines.py)

Reads the per-day test predictions of every model trained on all SJCET training months
(outputs/runs/<strategy>_f1.0_s<seed>/local_test_pred.npz and outputs/baselines/*_f1.0_s*.npz)
and writes outputs/analysis.json.

Day sets, per variable and lead day:
  all     every test day with a register reading (what metrics.json reports)
  common  only days on which persistence can be scored, i.e. the register also has a reading on
          the issue day; every model is scored on the same days here
  clean   `all` minus days inside a run of >= STUCK identical consecutive register readings of that
          variable (the maximum thermometer was often not reset)

Seeds: a model's score is the mean over its seeds; significance uses the per-day squared error
averaged over seeds, i.e. the expected loss of the training procedure, not of one lucky run.
Significance: paired moving-block bootstrap of the RMSE difference (blocks of BLOCK consecutive
issue days, NBOOT resamples) and a Diebold-Mariano test on the squared-error differential with a
Newey-West variance (lag BLOCK-1) and the Harvey small-sample correction.
"""
import json

import numpy as np
import pandas as pd
from scipy import stats

from wx import OUTS

STUCK, BLOCK, NBOOT = 5, 7, 5000
VARS = {"tmax": 0, "tmin": 1, "rain": 2}
GNN = {"s123": "GNN 1→2→3", "s13": "GNN 1→3", "scratch": "GNN scratch"}
BASE = {"xgboost": "XGBoost", "climatology": "Climatology", "persistence": "Persistence",
        "persistence_last": "Persistence (last reading)", "reanalysis": "Reanalysis"}
PAIRS = [("s123", "scratch"), ("s13", "scratch"), ("s123", "s13"), ("s123", "xgboost"),
         ("s13", "xgboost"), ("s123", "climatology"), ("s13", "climatology"), ("s123", "persistence"),
         ("s13", "persistence"), ("s123", "persistence_last")]


def load():
    """{model key: [n_days, n_seeds, H, NREG] predictions}, obs [n_days, H, NREG], issued dates."""
    files = {k: sorted((OUTS / "runs").glob(f"{k}_f1.0_s*/local_test_pred.npz")) for k in GNN}
    files |= {k: sorted((OUTS / "baselines").glob(f"{k}_f1.0_s*.npz")) for k in BASE}
    ref = np.load(files["s123"][0], allow_pickle=True)
    issued, obs = ref["issued"], ref["obs"].astype(float)
    preds, seeds = {}, {}
    for k, fs in files.items():
        if not fs:
            raise SystemExit(f"no predictions for {k}: run train.py / baselines.py first")
        arr = []
        for f in fs:
            z = np.load(f, allow_pickle=True)
            pos = pd.Index(z["issued"]).get_indexer(issued)
            if (pos < 0).any():
                raise SystemExit(f"{f} lacks some test days")
            if not np.allclose(z["obs"][pos], obs, equal_nan=True):
                raise SystemExit(f"{f}: observations differ from the GNN's")
            arr.append(z["pred"][pos].astype(float))
        preds[k] = np.stack(arr, 1)
        seeds[k] = [f.parent.name if f.name == "local_test_pred.npz" else f.stem for f in fs]
    return preds, obs, pd.to_datetime(issued), seeds


def stuck_mask(obs, issued, j):
    """[n_days, H] True where the target reading lies in a run of >= STUCK identical readings."""
    tgt = {}
    for d in range(obs.shape[1]):
        for t, v in zip(issued + pd.Timedelta(days=d + 1), obs[:, d, j]):
            if not np.isnan(v):
                tgt[t] = v
    s = pd.Series(tgt).sort_index()
    run = (s != s.shift()).cumsum()
    stuck = s[s.groupby(run).transform("size") >= STUCK].index
    return np.stack([np.isin(issued + pd.Timedelta(days=d + 1), stuck) for d in range(obs.shape[1])], 1)


def dm_test(d, lag):
    """Diebold-Mariano with Newey-West variance and Harvey et al. correction; two-sided p."""
    n = len(d)
    dc = d - d.mean()
    v = dc @ dc / n
    for k in range(1, lag + 1):
        v += 2 * (1 - k / (lag + 1)) * (dc[k:] @ dc[:-k]) / n
    stat = d.mean() / np.sqrt(v / n)
    h = 1
    stat *= np.sqrt((n + 1 - 2 * h + h * (h - 1) / n) / n)
    return float(stat), float(2 * stats.t.sf(abs(stat), n - 1))


def block_boot(se_a, se_b, rng):
    """95% interval of RMSE(a) - RMSE(b) from a moving-block bootstrap over issue days."""
    n = len(se_a)
    starts = rng.integers(0, n - BLOCK + 1, size=(NBOOT, -(-n // BLOCK)))
    idx = (starts[..., None] + np.arange(BLOCK)).reshape(NBOOT, -1)[:, :n]
    diff = np.sqrt(se_a[idx].mean(1)) - np.sqrt(se_b[idx].mean(1))
    return [float(x) for x in np.percentile(diff, [2.5, 97.5])]


def main():
    preds, obs, issued, seeds = load()
    H = obs.shape[1]
    rng = np.random.default_rng(0)
    out = {"settings": {"stuck_run": STUCK, "block": BLOCK, "n_boot": NBOOT}, "seeds": seeds,
           "stuck_share": {}, "scores": [], "seed_spread": [], "tests": []}

    for var, j in VARS.items():
        ok_obs = ~np.isnan(obs[..., j])
        ok_pers = ~np.isnan(preds["persistence"][:, 0, :, j])
        stuck = stuck_mask(obs, issued, j) if var != "rain" else np.zeros_like(ok_obs)
        sets = {"all": ok_obs, "common": ok_obs & ok_pers, "clean": ok_obs & ~stuck}
        if var != "rain":
            out["stuck_share"][var] = {f"lead{d + 1}": float(stuck[ok_obs[:, d], d].mean()) for d in range(H)}
        # per-day squared error, averaged over seeds: [n_days, H]
        with np.errstate(all="ignore"):
            se = {k: np.nanmean((p[..., j] - obs[:, None, :, j]) ** 2, axis=1) for k, p in preds.items()}
        for k, p in preds.items():
            for d in range(H):
                e_seed = (p[:, :, d, j] - obs[:, None, d, j]) ** 2  # [n, seeds]
                for name, m in sets.items():
                    sel = m[:, d] & ~np.isnan(se[k][:, d])
                    if var == "rain" and name == "clean":
                        continue
                    rmse_seeds = np.sqrt(e_seed[sel].mean(0))
                    clim = np.sqrt(se["climatology"][sel, d].mean())
                    pers_sel = sel & ok_pers[:, d]
                    row = {"var": var, "lead": d + 1, "days": name, "model": k, "n": int(sel.sum()),
                           "rmse": float(rmse_seeds.mean()), "rmse_sd": float(rmse_seeds.std(ddof=1)) if len(rmse_seeds) > 1 else 0.0,
                           "n_seeds": int(len(rmse_seeds)),
                           # MSE skill score: 1 - MSE / MSE_reference, on the same days
                           "skill_clim": float(1 - se[k][sel, d].mean() / clim ** 2)}
                    if name == "common":
                        row["skill_pers"] = float(1 - se[k][pers_sel, d].mean() / se["persistence"][pers_sel, d].mean())
                    out["scores"].append(row)
        for a, b in PAIRS:
            for d in range(H):
                for name in ("common", "all") if "persistence" not in b else ("common",):
                    sel = sets[name][:, d] & ~np.isnan(se[a][:, d]) & ~np.isnan(se[b][:, d])
                    if b == "persistence":
                        sel &= ok_pers[:, d]
                    ea, eb = se[a][sel, d], se[b][sel, d]
                    stat, p = dm_test(ea - eb, BLOCK - 1)
                    lo, hi = block_boot(ea, eb, rng)
                    out["tests"].append({"var": var, "lead": d + 1, "days": name, "a": a, "b": b, "n": int(sel.sum()),
                                         "rmse_a": float(np.sqrt(ea.mean())), "rmse_b": float(np.sqrt(eb.mean())),
                                         "diff": float(np.sqrt(ea.mean()) - np.sqrt(eb.mean())),
                                         "ci95": [lo, hi], "dm_stat": stat, "dm_p": p})

    (OUTS / "analysis.json").write_text(json.dumps(out, indent=1))

    sc = pd.DataFrame(out["scores"])
    for var in ("tmax", "tmin"):
        t = sc[(sc["var"] == var) & sc.lead.isin([1, 6])]
        piv = t.pivot_table(index="model", columns=["days", "lead"], values="rmse").round(2)
        print(f"\n{var} RMSE (mean over seeds)\n{piv.to_string()}")
        sd = t[(t.days == "all")].pivot_table(index="model", columns="lead", values=["rmse_sd", "n_seeds", "skill_clim"]).round(3)
        print(sd.to_string())
        sp = t[(t.days == "common")].pivot_table(index="model", columns="lead", values="skill_pers").round(3)
        print("skill vs persistence (common days)\n" + sp.to_string())
    print("\nstuck share", json.dumps(out["stuck_share"], indent=0)[:400])
    ts = pd.DataFrame(out["tests"])
    ts = ts[ts.lead.isin([1, 6]) & (ts["var"] != "rain")]
    ts["ci"] = ts.ci95.map(lambda c: f"[{c[0]:+.2f},{c[1]:+.2f}]")
    print("\n" + ts[["var", "lead", "days", "a", "b", "n", "rmse_a", "rmse_b", "diff", "ci", "dm_p"]].round(3).to_string(index=False))


if __name__ == "__main__":
    main()
