"""Fill the gaps in sjcet_daily_v2.csv (Covid-19 closures, holidays, weekends) from NASA POWER.

    uv run python fill_gaps.py

Writes a separate, flagged copy and never changes the observed file:
  ../data/sjcet/sjcet_daily_v2_filled.csv   one row per day: tmax, tmin, rain and where each came from
  sheets "filled" and "fill_method" added to ../data/sjcet/sjcet_daily_v2.xlsx, if that workbook exists

Method (details and error scores in docs/sjcet-gaps.md):
  Temperature. Fit register = a + b * POWER + month offset, by least squares, on
    qc-ok days. POWER is aligned to the register's time: the register's Tmax on
    date D is the maximum of D-1, so it is paired with POWER tmax of D-1. Tmin stays on D.
    The 2015-2016 model test years are left out of the fit.
  Rain. The gauge is emptied only when read, so a reading after unread days holds
    the rain of the whole span. Spans up to MAX_SPAN days are split across their
    days in proportion to POWER daily rain, keeping the gauge total. Longer spans
    (the 2020 and 2021 closures) use POWER rain scaled by the register/POWER
    ratio for that calendar month (from one-day readings), because evaporation and
    overflow over weeks make the gauge total unreliable. Every multi-day reading
    is kept, as written, in rain_gauge_total_mm.
Filled values are estimates. Never use them to score a forecast.
"""
from pathlib import Path

import numpy as np
import pandas as pd

from assemble import gaps

HERE = Path(__file__).parent
OUT = HERE.parent / "data" / "sjcet"
POWER = HERE.parent / "model" / "raw" / "power" / "9.727_76.727.csv"   # the SJCET grid cell
FIT_EXCLUDE = (2015, 2016)       # model test years: keep them out of anything fitted
MAX_SPAN = 14                    # days; longer accumulations are not split
LOCAL_DAYS = {"tmax_c": 90}      # Tmax: also remove the mean residual of observed days within this many days
TEST_GAP = 30                    # held-out check hides this many days either side of the scored day


def design(p, month):
    m = pd.get_dummies(month).reindex(columns=range(1, 13), fill_value=0).to_numpy(float)
    return np.column_stack([p, m])          # slope + one intercept per calendar month


def fit(y, p, month):
    ok = y.notna() & p.notna()
    coef, *_ = np.linalg.lstsq(design(p[ok], month[ok]), y[ok], rcond=None)
    return coef


def predict(coef, p, month):
    return pd.Series(design(p, month) @ coef, index=p.index)


def local_offset(res, days, gap=0):
    """Mean residual of observed days within `days` of each date, ignoring the `gap` days either side."""
    r = res.dropna()
    out = {}
    for t in res.index:
        lo, hi = t - pd.Timedelta(days=days + gap), t + pd.Timedelta(days=days + gap)
        w = r[lo:hi]
        w = w[(w.index < t - pd.Timedelta(days=gap)) | (w.index > t + pd.Timedelta(days=gap))] if gap else w
        out[t] = w.mean() if len(w) >= 5 else 0.0
    return pd.Series(out)


def scores(y, yhat):
    e = (yhat - y).dropna()
    return dict(n=len(e), rmse=round(float(np.sqrt((e ** 2).mean())), 2), bias=round(float(e.mean()), 2))


def main():
    d = pd.read_csv(OUT / "sjcet_daily_v2.csv", parse_dates=["date"]).set_index("date")
    pw = pd.read_csv(POWER, parse_dates=["date"]).set_index("date").reindex(d.index.union(d.index - pd.Timedelta(days=1)))
    month = pd.Series(d.index.month, index=d.index)
    ok = d.qc_flag.eq("ok")
    feats = {"tmax_c": pw.tmax.shift(1).reindex(d.index),      # register Tmax on D = max of D-1
             "tmin_c": pw.tmin.reindex(d.index)}
    out = pd.DataFrame(index=d.index)
    report = []
    for col, p in feats.items():
        y = d[col].where(ok)
        train = y.where(~d.index.year.isin(FIT_EXCLUDE))
        # held-out check: fit on 2010-2014, score on 2017-2022
        early, late = train.where(d.index.year <= 2014), train.where(d.index.year >= 2017)
        coef = fit(early, p, month)
        clim = early.groupby(month).mean()
        base = predict(coef, p, month)
        report += [dict(target=col, method="regression on POWER (fit 2010-14)", **scores(late, base)),
                   dict(target=col, method="raw POWER", **scores(late, p)),
                   dict(target=col, method="monthly climatology (2010-14)", **scores(late, month.map(clim)))]
        if col in LOCAL_DAYS:
            idx = late.dropna().index
            off = local_offset((y - base).where(d.index.year >= 2017), LOCAL_DAYS[col], TEST_GAP).reindex(idx)
            report.append(dict(target=col, method=f"regression + local offset ({TEST_GAP}-day gap simulated)",
                               **scores(late, base.reindex(idx) + off)))
        coef = fit(train, p, month)
        est = predict(coef, p, month)
        if col in LOCAL_DAYS:
            est = est + local_offset(y - est, LOCAL_DAYS[col])
        est = est.round(1)
        out[col] = d[col].fillna(est)
        out[col.replace("_c", "_src")] = np.where(d[col].notna(), np.where(ok, "observed", "observed_suspect"),
                                                  np.where(est.notna(), "imputed_power", "missing"))

    # rain: rebuild each gauge reading's span and share it out
    rain, src = d.rain_mm.copy(), pd.Series(np.where(d.rain_mm.notna(), "observed", "missing"), index=d.index, dtype=object)
    pr = pw.rain.shift(1).reindex(d.index).clip(lower=0)          # register rain on D fell mostly on D-1
    read = d.index[d.rain_mm.notna()]
    # register/POWER ratio per calendar month, from one-day readings only (the day before was read too)
    single = d.rain_mm.notna() & d.rain_mm.shift(1, freq="D").reindex(d.index).notna() & pr.notna()
    ratio = (d.rain_mm[single].groupby(month[single]).sum() / pr[single].groupby(month[single]).sum()) \
        .reindex(range(1, 13)).fillna(1.0)
    gauge = pd.Series(np.nan, index=d.index)
    for prev, cur in zip(read[:-1], read[1:]):
        span = pd.date_range(prev + pd.Timedelta(days=1), cur)
        if len(span) == 1:
            continue
        gauge[cur] = d.rain_mm[cur]
        if len(span) <= MAX_SPAN:
            w = pr.reindex(span).fillna(0)
            w = w / w.sum() if w.sum() > 0 else pd.Series(1 / len(span), index=span)
            rain[span] = (d.rain_mm[cur] * w).round(1)
            src[span] = f"disaggregated ({len(span)}-day gauge total)"
        else:
            rain[span] = (pr.reindex(span) * month.reindex(span).map(ratio)).round(1)
            src[span] = f"power_scaled (gap of {len(span)} days)"
    out["rain_mm"], out["rain_src"] = rain, src
    out["rain_gauge_total_mm"] = gauge          # the reading itself, where it held more than one day
    print("register/POWER rain ratio by month:", ratio.round(2).to_dict())

    kind = pd.Series("", index=d.index, dtype=object)
    for g in gaps(d.reset_index()).itertuples():
        kind[g.first:g.last] = g.kind
    out["gap_kind"] = kind
    out = out.reset_index()
    out.to_csv(OUT / "sjcet_daily_v2_filled.csv", index=False, date_format="%Y-%m-%d")

    rep = pd.DataFrame(report)
    print(rep.to_string(index=False))
    print(out.filter(like="_src").apply(lambda s: s.str.split(" ").str[0].value_counts()).fillna(0).astype(int))
    method = pd.DataFrame({"note": [
        "Sheet filled: the daily sheet with gaps filled. FOR GAP FILLING ONLY: never score a forecast on filled values.",
        "tmax/tmin: register = a + b*POWER + month offset, least squares on qc-ok days, 2015-2016 left out. "
        "Register Tmax on D is paired with POWER tmax of D-1. Tmax then has the mean residual of "
        f"observed days within {LOCAL_DAYS['tmax_c']} days added, because the register runs warmer after 2016.",
        f"rain: a reading after unread days holds the whole span; spans up to {MAX_SPAN} days are shared out "
        "in proportion to POWER rain, keeping the gauge total. Longer gaps use POWER rain x the register/POWER ratio "
        "for the month (from one-day readings). rain_gauge_total_mm keeps each multi-day reading as written.",
        "*_src says where each value came from: observed, observed_suspect, imputed_power, disaggregated, power_scaled.",
        "Held-out check below: fitted on 2010-2014 and scored on qc-ok days of 2017-2022 (degC). "
        "The local-offset row hides 30 days either side of each scored day, like a closure.",
    ]})
    if not (OUT / "sjcet_daily_v2.xlsx").exists():  # written only by assemble.py --xlsx
        return
    with pd.ExcelWriter(OUT / "sjcet_daily_v2.xlsx", engine="openpyxl", mode="a", if_sheet_exists="replace") as xw:
        out.to_excel(xw, sheet_name="filled", index=False)
        pd.concat([method, rep.astype(str).apply(" | ".join, axis=1).rename("note").to_frame()]).to_excel(
            xw, sheet_name="fill_method", index=False)
        for name in ("filled", "fill_method"):
            ws = xw.book[name]
            ws.freeze_panes = "A2"
            for c in ws.columns:
                w = max(len(str(x.value or "")) for x in c[:200])
                ws.column_dimensions[c[0].column_letter].width = min(max(10, w + 2), 100)


if __name__ == "__main__":
    main()
