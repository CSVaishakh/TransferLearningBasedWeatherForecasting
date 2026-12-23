"""Download NOAA GSOD daily files for the stations in the Kerala box.

    uv run python data/download_gsod.py [--workers 4]

Stations: every Indian station of the ISD registry inside `regions.kerala` whose record
overlaps `power.years`. Writes, under raw/gsod/:
  isd-history.csv              the station registry
  kerala/<year>/<id>.csv       one file per station and year that NOAA has
  kerala_stations.csv          id, name, lat, lon, days, coverage_pct (best covered first)
Files already present are kept, so it is safe to re-run. build_dataset.py then keeps the
stations above `gsod.min_coverage_pct` that are not in `gsod.exclude`.
"""
import argparse
import pathlib
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import pandas as pd
import yaml

HERE = pathlib.Path(__file__).resolve().parent.parent
CFG = yaml.safe_load((HERE / "config.yaml").read_text())
OUT = HERE / "raw" / "gsod"
REGISTRY_URL = "https://www.ncei.noaa.gov/pub/data/noaa/isd-history.csv"
GSOD_URL = "https://www.ncei.noaa.gov/data/global-summary-of-the-day/access/{year}/{id}.csv"


def fetch(url, target, retries=4):
    """Download url to target. Returns 'skip', 'ok' or 'none' (NOAA has no such file)."""
    if target.exists():
        return "skip"
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                body = r.read()
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return "none"
            if attempt == retries - 1:
                raise
        except OSError:
            if attempt == retries - 1:
                raise
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".part")
    tmp.write_bytes(body)
    tmp.rename(target)
    return "ok"


def stations(registry, years):
    """Indian stations inside the Kerala box whose record overlaps the years."""
    reg = pd.read_csv(registry, dtype=str)
    lat, lon = (pd.to_numeric(reg[c], errors="coerce") for c in ("LAT", "LON"))
    box = CFG["regions"]["kerala"]
    keep = (reg.CTRY.eq("IN") & lat.between(box["south"], box["north"]) & lon.between(box["west"], box["east"])
            & (reg.BEGIN.str[:4].astype(int) <= years[1]) & (reg.END.str[:4].astype(int) >= years[0]))
    return pd.DataFrame({"id": reg.USAF + reg.WBAN, "name": reg["STATION NAME"], "lat": lat, "lon": lon})[keep]


def coverage(st, years):
    """Add the number of days on disk and their share of the period, best covered first."""
    total = len(pd.date_range(f"{years[0]}-01-01", f"{years[1]}-12-31"))
    days = [sum(pd.read_csv(f, usecols=["DATE"]).DATE.nunique() for f in (OUT / "kerala").glob(f"*/{i}.csv"))
            for i in st.id]
    st = st.assign(days=days)
    st["coverage_pct"] = (100 * st.days / total).round().astype(int)
    return st.sort_values("days", ascending=False, kind="stable")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    years = CFG["power"]["years"]
    fetch(REGISTRY_URL, OUT / "isd-history.csv")
    st = stations(OUT / "isd-history.csv", years)
    jobs = [(GSOD_URL.format(year=y, id=i), OUT / "kerala" / str(y) / f"{i}.csv")
            for i in st.id for y in range(years[0], years[1] + 1)]
    print(f"{len(st)} stations, {len(jobs)} station-years", flush=True)
    with ThreadPoolExecutor(a.workers) as pool:
        res = pd.Series(list(pool.map(lambda j: fetch(*j), jobs)))
    print("files:", res.value_counts().to_dict(), "(none = NOAA has no file for that year)")
    st = coverage(st, years)
    st.to_csv(OUT / "kerala_stations.csv", index=False)
    print(st[st.days > 0].to_string(index=False))


if __name__ == "__main__":
    main()
