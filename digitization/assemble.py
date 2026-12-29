"""Assemble hand transcriptions into data/sjcet/sjcet_daily_v2.csv (docs/data-contracts.md §1).

    uv run python assemble.py            # v2: work/transcripts_v2 -> sjcet_daily_v2.csv, 2010-07..2022-06
    uv run python assemble.py --dir work/transcripts --name "" --end 2016-12-31   # the old v1 file

--name sets the suffix of the outputs (sjcet_daily_<name>.csv, pages_<name>.csv,
qc_report_<name>.csv); --name "" writes sjcet_daily.csv. --fallback fills months
that --dir has no page for from another transcript folder. --xlsx also writes
the same table as sjcet_daily<suffix>.xlsx, with sheets for monthly rain
checks, the page inventory and the gaps (runs of days with no reading).
Written totals come from --totals; a month missing there uses the
written_total_cm in its page header.

Reads work/transcripts_v2/m*.csv (one per register month, values exactly as
written, rain in cm) and work/monthly_totals.csv (rainfall totals written on
the monthly summary pages). Writes:
  ../data/sjcet/sjcet_daily_v2.csv   one row per calendar day, 2010-07-01..2022-06-30
  work/pages_v2.csv                  page inventory (page_id, source, year, month, ...)
  work/qc_report_v2.csv              per-month rain checksum and flag counts
"""
import argparse
import re
from pathlib import Path

import numpy as np
import pandas as pd

from check_transcripts import read

HERE = Path(__file__).parent
TDIR = HERE / "work" / "transcripts"
OUT = HERE.parent / "data" / "sjcet"

# Remarks that mean the value was hard to read or is physically doubtful
DOUBT = re.compile(r"doubtful|ambiguous|or \d|uncertain|unreadable|obscured|overwritten|struck|"
                   r"as written|likely|shifted|corrected|unclear|stray", re.I)
ACCUM = re.compile(r"accumulated", re.I)
SUM_TOL_CM = 0.1


def rh_pct(t, tw, p=1005.0, a=0.000799):
    """Relative humidity from dry/wet bulb (°C), Stevenson-screen psychrometer."""
    es = lambda x: 6.112 * np.exp(17.67 * x / (x + 243.5))
    e = es(tw) - a * p * (t - tw)
    return np.clip(100 * e / es(t), 0, 100)


def hhmm(s):
    """'9:00', '9:00am', '10:30 am', '9am', '9' -> 'HH:MM'; anything else -> ''."""
    m = re.fullmatch(r"\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\.?\s*", s, re.I) if isinstance(s, str) else None
    if not m or (not m.group(2) and not m.group(3) and int(m.group(1)) > 12):
        return ""
    h = int(m.group(1)) % 12 + (12 if (m.group(3) or "").lower() == "pm" else 0) if m.group(3) else int(m.group(1))
    return f"{h:02d}:{int(m.group(2) or 0):02d}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="work/transcripts_v2", help="transcript folder, relative to digitization/")
    ap.add_argument("--name", default="v2", help="suffix for the output files; \"\" for none")
    ap.add_argument("--totals", default="work/monthly_totals.csv")
    ap.add_argument("--end", default="2022-06-30", help="last calendar day of the output")
    ap.add_argument("--fallback", default="", help="transcript folder for months --dir lacks")
    ap.add_argument("--xlsx", action="store_true", help="also write an Excel workbook")
    args = ap.parse_args()
    sfx = f"_{args.name}" if args.name else ""
    totals = pd.read_csv(HERE / args.totals).set_index(["year", "month"])
    rows, pages, report = [], [], []
    paths = sorted((HERE / args.dir).glob("m*.csv"))
    if args.fallback:
        have = {tuple(int(read(p)[0][k]) for k in ("year", "month")) for p in paths}
        paths += [p for p in sorted((HERE / args.fallback).glob("m*.csv"))
                  if tuple(int(read(p)[0][k]) for k in ("year", "month")) not in have]
    for path in paths:
        meta, df = read(path)
        pid = path.stem if path.parent == HERE / args.dir else f"{path.parent.name}/{path.stem}"
        y, m = int(meta["year"]), int(meta["month"])
        pages.append(dict(page_id=pid, source=meta['source'] if "/" in meta['source'] else f"Main/{meta['source']}", year=y, month=m,
                          layout=meta.get("columns", ""), duplicate_of=meta.get("duplicate_of", "")))
        if "duplicate_of" in meta:
            continue
        written = totals.total_cm.get((y, m), np.nan)
        if pd.isna(written) and meta.get("written_total_cm", "") not in ("", "NA"):
            written = float(meta["written_total_cm"])
        rain_sum = round(df.rain_cm.sum(), 2)
        observed = df[["dry", "wet", "min", "max", "rain_cm"]].notna().any(axis=1)
        sum_ok = observed.sum() == 0 or pd.isna(written) or abs(rain_sum - written) <= SUM_TOL_CM
        for _, r in df.iterrows():
            flags, notes = [], []
            rem = r.remarks if isinstance(r.remarks, str) else ""
            vals = {k: r[k] for k in ("dry", "wet", "min", "max", "rain_cm")}
            has = any(pd.notna(v) for v in vals.values())
            if has:
                if DOUBT.search(rem):
                    flags.append("suspect")
                if ACCUM.search(rem):
                    flags.append("suspect")
                    notes.append("rain may be accumulated over unobserved days")
                if pd.notna(vals["wet"]) and pd.notna(vals["dry"]) and vals["wet"] > vals["dry"]:
                    flags.append("suspect")
                    notes.append("wet>dry")
                if pd.notna(vals["min"]) and pd.notna(vals["max"]) and vals["min"] >= vals["max"]:
                    flags.append("suspect")
                    notes.append("min>=max")
                if pd.notna(vals["min"]) and pd.notna(vals["dry"]) and vals["min"] > vals["dry"] + 1:
                    flags.append("suspect")
                    notes.append("min>dry")
                if pd.notna(vals["rain_cm"]) and not sum_ok:
                    flags.append("suspect")
                    notes.append(f"month rain sum {rain_sum:.2f} cm != written total {written:.2f} cm")
            if rem:
                notes.insert(0, rem)
            t, tw = vals["dry"], vals["wet"]
            rh = rh_pct(t, tw) if pd.notna(t) and pd.notna(tw) else np.nan
            rows.append(dict(
                date=f"{y}-{m:02d}-{int(r.day):02d}", obs_time=hhmm(r.time) if has else "",
                rain_mm=round(vals["rain_cm"] * 10, 1) if pd.notna(vals["rain_cm"]) else np.nan,
                dry_bulb_c=t, wet_bulb_c=tw, tmin_c=vals["min"], tmax_c=vals["max"],
                rh_pct=round(rh, 1) if pd.notna(rh) else np.nan,
                source_page=pid, qc_flag="suspect" if flags else "ok",
                qc_note="; ".join(notes)))
        report.append(dict(year=y, month=m, page_id=pid, rain_sum_cm=rain_sum, written_total_cm=written,
                           diff_cm=round(rain_sum - written, 2),
                           checksum_ok="no written total" if pd.isna(written) else sum_ok,
                           days_observed=int(observed.sum())))

    daily = pd.DataFrame(rows)
    # complete calendar (also covers any day a page has no row for)
    cal = pd.DataFrame({"date": pd.date_range("2010-07-01", args.end).strftime("%Y-%m-%d")})
    daily = cal.merge(daily, on="date", how="left")
    assert daily.date.is_unique
    OUT.mkdir(parents=True, exist_ok=True)
    daily.to_csv(OUT / f"sjcet_daily{sfx}.csv", index=False, float_format="%.6g")
    pd.DataFrame(pages).to_csv(HERE / "work" / f"pages{sfx}.csv", index=False)
    rep = pd.DataFrame(report).sort_values(["year", "month"])
    rep.to_csv(HERE / "work" / f"qc_report{sfx}.csv", index=False)
    if args.xlsx:
        write_xlsx(OUT / f"sjcet_daily{sfx}.xlsx", daily, rep, pd.DataFrame(pages))

    obs = daily[daily[["dry_bulb_c", "tmax_c", "rain_mm"]].notna().any(axis=1)]
    print(f"{len(daily)} days, {len(obs)} with observations "
          f"({len(obs) / len(daily):.0%}); qc: {obs.qc_flag.value_counts().to_dict()}")
    bad = rep[rep.checksum_ok.eq(False)]
    print(f"rain checksum: {rep.checksum_ok.eq(True).sum()}/{len(rep)} months match, "
          f"{len(bad)} differ, {rep.checksum_ok.eq('no written total').sum()} have no written total")
    print(bad.to_string(index=False))
    print("RH:", obs.rh_pct.describe().round(1).to_dict())


def gaps(daily):
    """Runs of consecutive days with no reading, with the remarks written for them."""
    obs = daily[["dry_bulb_c", "wet_bulb_c", "tmin_c", "tmax_c", "rain_mm"]].notna().any(axis=1)
    run = (obs != obs.shift()).cumsum()
    out = []
    for _, g in daily[~obs].groupby(run[~obs]):
        notes = [n for n in g.qc_note.fillna("") if n]
        text = "; ".join(dict.fromkeys(notes))
        kind = ("covid closure" if re.search(r"covid|lockdown", text, re.I) else
                "no page" if g.source_page.isna().all() else
                "holiday/weekend" if notes else "not recorded")
        out.append(dict(first=g.date.iloc[0], last=g.date.iloc[-1], days=len(g), kind=kind, remarks=text[:300]))
    return pd.DataFrame(out)


def write_xlsx(path, daily, rep, pages):
    readme = pd.DataFrame({"note": [
        "SJCET Palai weather register, digitized by hand from the page photos and scans.",
        "Sheet daily: one row per calendar day. Columns as in docs/data-contracts.md section 1.",
        "Values are on the date written in the register (rain and Tmax are for the previous day; "
        "build_dataset.load_sjcet shifts them). Do not shift this file.",
        "Blank means not recorded. It is never zero.",
        "qc_flag=suspect: hard to read, physically doubtful, possibly accumulated rain, "
        "or the month's rain does not add up to the written total. qc_note says which.",
        "Sheet monthly: rain sum per month against the total written in the register.",
        "Sheet gaps: runs of days with no reading, including the Covid-19 closures.",
        "Sheet pages: which photo or scan each month was read from.",
    ]})
    with pd.ExcelWriter(path, engine="openpyxl") as xw:
        readme.to_excel(xw, sheet_name="readme", index=False)
        daily.to_excel(xw, sheet_name="daily", index=False)
        rep.to_excel(xw, sheet_name="monthly", index=False)
        gaps(daily).to_excel(xw, sheet_name="gaps", index=False)
        pages.to_excel(xw, sheet_name="pages", index=False)
        for ws in xw.book.worksheets:
            ws.freeze_panes = "A2"
            for col in ws.columns:
                width = max(len(str(c.value or "")) for c in col[:200])
                ws.column_dimensions[col[0].column_letter].width = min(max(10, width + 2), 60)


if __name__ == "__main__":
    main()
