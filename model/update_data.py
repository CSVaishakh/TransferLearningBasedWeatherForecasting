"""Bring the regional data up to date: NASA POWER for every grid node, NOAA SSOD for the stations.

    uv run python update_data.py [--workers 4] [--force]

Writes raw/recent/ (raw/power and raw/gsod, behind the published results, are never changed):
  power/<lat>_<lon>.csv    days after `power.years`
  ssod/<year>/<id>.csv     NOAA station files, under their GSOD id
  ssod/offsets.json        GSOD minus SSOD mean max/min temperature per station
  status.json              what was updated and how far the data reaches
Each run fetches the last `live.refetch_days` days again, because NASA replaces its preliminary values
and adds cloud cover about 3 months later. Nodes fetched in the last 12 hours are skipped, so an
interrupted run continues where it stopped. A full run takes about 8 minutes.
"""
import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

import pandas as pd

from sources import CFG, HERE, OFFSETS, RECENT, fetch_power, fetch_ssod, parse_ssod

FRESH = 12 * 3600
CORE = ["tmax", "tmin", "tmean", "td", "rain", "ps", "u10", "v10"]


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    tmp.write_bytes(text if isinstance(text, bytes) else text.encode())
    tmp.rename(path)


def update_power(row, force):
    f = RECENT / "power" / row.file
    if f.exists() and not force and time.time() - f.stat().st_mtime < FRESH:
        return "skip"
    first = date(CFG["power"]["years"][1] + 1, 1, 1)
    old = pd.read_csv(f, index_col="date", parse_dates=True) if f.exists() else None
    start = first
    if old is not None and len(old):
        start = max(first, old.index.max().date() - timedelta(days=CFG["live"]["refetch_days"]))
    new = fetch_power(row.lat, row.lon, start, date.today())
    if old is not None:
        new = new.combine_first(old)      # new values win; a value NASA no longer returns is kept
    new = new.loc[:new.dropna(how="all").index.max()]
    write(f, new.to_csv(float_format="%.2f"))
    return "ok"


def update_ssod(sid, force):
    """Station files from 2022 (the overlap with GSOD) to now; finished years are fetched once."""
    n = 0
    for y in range(CFG["ssod"]["first_year"], date.today().year + 1):
        f = RECENT / "ssod" / str(y) / f"{sid}.csv"
        old_year = y < date.today().year - 1
        if f.exists() and not force and (old_year or time.time() - f.stat().st_mtime < FRESH):
            continue
        body = fetch_ssod(sid, y)
        if body:
            write(f, body)
            n += 1
    return n


def ssod_files(sid):
    return sorted((RECENT / "ssod").glob(f"[0-9]*/{sid}.csv"))


def gsod_offsets():
    """Mean GSOD - SSOD of max and min on the days both have."""
    f2c = lambda s: (pd.to_numeric(s, errors="coerce").where(lambda v: v < 9999) - 32) * 5 / 9
    out = {}
    for sid in CFG["ssod"]["stations"]:
        x = parse_ssod(sid, ssod_files(sid))
        files = [f for y in range(CFG["ssod"]["first_year"], 2026)
                 for f in (HERE / "raw" / "gsod" / "kerala" / str(y)).glob(f"{sid}.csv")]
        if x.empty or not files:
            continue
        g = pd.concat(pd.read_csv(f, dtype=str) for f in files)
        g.index = pd.to_datetime(g.DATE)
        d = {"tmax": (f2c(g.MAX) - x.tmax).dropna(), "tmin": (f2c(g.MIN) - x.tmin).dropna()}
        if min(map(len, d.values())) >= 180:
            out[sid] = {k: round(float(v.mean()), 2) for k, v in d.items()} | {"days": len(d["tmax"])}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4, help="parallel requests; NASA asks for few")
    ap.add_argument("--force", action="store_true", help="also fetch what was fetched in the last 12 hours")
    a = ap.parse_args()
    nodes = pd.read_csv(HERE / "raw" / "power" / "nodes.csv")
    t0, res, failed = time.time(), {}, []

    def job(r):
        try:
            return r.file, update_power(r, a.force)
        except Exception as e:
            return r.file, f"failed: {e}"

    with ThreadPoolExecutor(a.workers) as pool:
        for i, (f, status) in enumerate(pool.map(job, nodes.itertuples()), 1):
            res[status.split(":")[0]] = res.get(status.split(":")[0], 0) + 1
            if status.startswith("failed"):
                failed.append(f)
                print(f, status, flush=True)
            if i % 200 == 0:
                print(f"POWER {i}/{len(nodes)} ({time.time() - t0:.0f} s)", flush=True)
    if failed and len(failed) <= 0.1 * len(nodes):   # NASA limits the request rate: wait, then go one by one
        print(f"trying {len(failed)} nodes again in a minute", flush=True)
        time.sleep(60)
        again = nodes[nodes.file.isin(failed)]
        failed = [f for f, status in map(job, again.itertuples()) if status.startswith("failed")]
        res["failed"] = len(failed)
    print(f"POWER: {res}", flush=True)

    stations, last = {}, []
    for sid in CFG["ssod"]["stations"]:
        try:
            update_ssod(sid, a.force)
        except Exception as e:
            print(f"SSOD {sid} failed: {e}", flush=True)
    write(OFFSETS, json.dumps(gsod_offsets(), indent=1))
    for sid in CFG["ssod"]["stations"]:
        x = parse_ssod(sid, ssod_files(sid)).dropna(how="all")
        stations[sid] = None if x.empty else x.index.max().strftime("%Y-%m-%d")
    for f in nodes.file:
        p = RECENT / "power" / f
        if p.exists():
            ok = pd.read_csv(p, index_col="date")[CORE].notna().all(axis=1)
            last.append(ok[ok].index.max())
    have = len(last)
    status = {"updated": datetime.now().isoformat(timespec="minutes"),
              "power_through": min(last) if have == len(nodes) else None,
              "power_nodes": have, "power_failed": len(failed), "stations_through": stations}
    write(RECENT / "status.json", json.dumps(status, indent=1))
    print(json.dumps(status, indent=1))
    if have < len(nodes) or len(failed) > 0.02 * len(nodes):
        raise SystemExit(f"{len(failed)} POWER nodes failed: run again to fetch the rest")


if __name__ == "__main__":
    main()
