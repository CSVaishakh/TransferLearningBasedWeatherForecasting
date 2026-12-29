"""Recent data from the two online sources, shared by update_data.py, build_dataset.py --recent and live.py.

NASA POWER   daily point data, about 3 days behind (cloud cover about 3 months behind)
NOAA SSOD    Synoptic Summary of the Day, about 6 days behind. It replaced GSOD, which
             received its last update on 2025-08-29.

SSOD differs from GSOD in three ways that matter here (checked on 2015, 2018, 2022 and 2024):
- Stations have GHCN ids; `ssod.stations` in config.yaml maps the GSOD ids to them. Coimbatore
  has no SSOD record, so it is missing after August 2025.
- Mean temperature and dewpoint agree with GSOD (RMSE 0.1-0.4 degC; Cochin, whose successor is the
  airport 26 km away, 0.7-1.1). Max and min come from hourly reports and miss the true extremes by
  about 1 degC, so each station's mean offset from GSOD is removed (offsets.json, from update_data.py).
- Rain is used only when it is a 24-hour total (code G). Other codes are partial sums, or zeros that
  mean "not reported", and missing is not zero.
"""
import io
import json
import pathlib
import time
import urllib.error
import urllib.request

import numpy as np
import pandas as pd
import yaml

HERE = pathlib.Path(__file__).resolve().parent
CFG = yaml.safe_load((HERE / "config.yaml").read_text())
RECENT = HERE / "raw" / "recent"          # downloads newer than raw/power and raw/gsod
OFFSETS = RECENT / "ssod" / "offsets.json"
POWER_URL = ("https://power.larc.nasa.gov/api/temporal/daily/point?parameters={params}"
             "&community=AG&longitude={lon}&latitude={lat}&start={start}&end={end}&format=JSON")
SSOD_URL = ("https://www.ncei.noaa.gov/oa/synoptic-summary-of-the-day/v2/access/by-year/{year}/csv/"
            "SSOD_{id}_{year}.csv")


def _get(url, timeout=120, retries=5):
    """Body of url, or None when the server has no such file (404)."""
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if attempt == retries - 1:
                raise
        except OSError:
            if attempt == retries - 1:
                raise
        time.sleep(3 * 2 ** attempt)


def fetch_power(lat, lon, start, end):
    """Daily POWER values in the units of raw/power (pressure in kPa), NaN = missing."""
    v = CFG["power"]["variables"]
    body = _get(POWER_URL.format(params=",".join(p for p, _ in v), lat=lat, lon=lon,
                                 start=start.strftime("%Y%m%d"), end=end.strftime("%Y%m%d")))
    if body is None:
        raise RuntimeError(f"NASA POWER has no data for {lat}, {lon}")
    par = json.loads(body)["properties"]["parameter"]
    df = pd.DataFrame({name: par[p] for p, name in v})
    df.index = pd.to_datetime(df.index, format="%Y%m%d")
    df.index.name = "date"
    return df.replace(-999.0, np.nan)


def fetch_ssod(gsod_id, year):
    """CSV bytes of one station-year, or None if NOAA has none."""
    s = CFG["ssod"]["stations"].get(gsod_id)
    return _get(SSOD_URL.format(id=s, year=year)) if s else None


def parse_ssod(gsod_id, bodies, offsets=None):
    """SSOD CSVs (bytes or paths) -> tmax, tmin, tmean, td (degC) and rain (mm) per day.
    offsets: {id: {"tmax": x, "tmin": y}} is added to max and min; without an entry they are left
    out rather than used uncorrected. offsets=None returns the raw values (to compute offsets)."""
    cols = ["tmax", "tmin", "tmean", "td", "rain"]
    if not bodies:
        return pd.DataFrame(columns=cols, index=pd.DatetimeIndex([]), dtype=float)
    d = pd.concat(pd.read_csv(io.BytesIO(b) if isinstance(b, bytes) else b, low_memory=False) for b in bodies)
    d.index = pd.to_datetime(d.DATE)
    d = d[~d.index.duplicated()]
    num = lambda c: pd.to_numeric(d[c], errors="coerce").where(lambda s: s > -9999)
    out = pd.DataFrame({"tmax": num("max_temperature"), "tmin": num("min_temperature"),
                        "tmean": num("mean_temperature"), "td": num("mean_dew_point_temperature"),
                        "rain": num("total_precipitation")})
    full_day = d.total_precipitation_Measurement_Code.astype(str).str.strip().eq("G")
    out["rain"] = out.rain.where(full_day & (out.rain <= 500))
    if gsod_id in CFG["ssod"]["no_rain"]:
        out["rain"] = np.nan
    if offsets is not None:
        for v in ("tmax", "tmin"):
            out[v] = out[v] + offsets.get(gsod_id, {}).get(v, np.nan)
    # the range checks of build_dataset.load_gsod
    bad = ((out.tmax.notna() & ~out.tmax.between(15, 45)) | (out.tmin.notna() & ~out.tmin.between(5, 35))
           | (out.tmin > out.tmax))
    out.loc[bad, ["tmax", "tmin", "tmean"]] = np.nan
    return out


def load_offsets():
    return json.loads(OFFSETS.read_text()) if OFFSETS.exists() else {}
