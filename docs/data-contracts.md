# Data contracts

The formats of the files passed between parts. If you change one, update its producer, its consumers and this page
together. In the JSON files `version` is `1`; raise it for a breaking change.

General rules: dates are `YYYY-MM-DD`; temperatures °C; rain mm; missing values are empty in CSV and `null` in JSON.
**Missing never means zero.**

## 1. `data/sjcet/sjcet_daily_v2.csv`: the digitized register

Producer: `digitization/assemble.py`. Consumers: `model/data/build_dataset.py`, `GET /api/history`, `Report/tools/make_charts.py`.
One row per calendar day, 2010-07-01 to 2022-06-30 (4,383 rows), including days with no reading.

| Column | Unit | Notes |
|---|---|---|
| `date` | | The date **written in the register** |
| `obs_time` | IST | `HH:MM`, usually 08:20–09:00 |
| `rain_mm` | mm | Register value (cm) × 10. `0` = observed, no rain; empty = not recorded |
| `dry_bulb_c`, `wet_bulb_c` | °C | At the reading time |
| `tmin_c`, `tmax_c` | °C | As written |
| `rh_pct` | % | Calculated from dry and wet bulb |
| `source_page` | | Transcript ID, e.g. `m79`; see `digitization/work/pages.csv` |
| `qc_flag` | | `ok` or `suspect` (kept but doubtful). 454 rows are suspect. Unread days are `ok` |
| `qc_note` | | Remarks and reasons. `build_dataset.py` searches this text, see below |

- **Dates are not shifted here.** At 08:30 on day D the rain gauge and maximum thermometer describe day D−1.
  `load_sjcet` moves both; the minimum stays on D.
- **`qc_note` wording matters.** `TEMP_DOUBT` in `build_dataset.py` matches phrases such as `overwritten` or
  `wet>dry` to decide whether temperatures are dropped. Keep it in step with `DOUBT` in `assemble.py`.

## 2. `digitization/work/transcripts/mNN.csv`: the hand transcripts

One file per PDF page (v1, 2010–2016). `transcripts_v2/mYYYYMM.csv`, which the pipeline reads, has one file per month
to June 2022 in the same format. The first line is metadata, then a CSV with rain in **cm**, exactly as written:

```
# source=July2010-Dec2016.pdf#79 year=2010 month=7 columns=date|time|rain|dry|wet|min|max|remarks written_total_cm=
day,time,dry,wet,min,max,rain_cm,remarks
1,8:20,24,23,19,33,1.90,written 1.9; dry overwritten (24 or 28)
3,,,,,,,blank
```

`columns` records the page's own column order; the CSV order is always the same. `duplicate_of=m05` marks a
repeated scan, which is skipped.

## 3. `data/sjcet/cells.csv`: OCR'd cells (planned)

Nothing writes this yet. `GET /api/review/status` checks for it and reads `qc_flag` (`ok` or other) and `ocr_conf`
(0–1). Planned columns: `cell_id, page_id, page_path, crop_path, bbox, date, field, ocr_text, ocr_conf, value,
qc_flag, qc_reason`.

## 4. Forecast JSON

Producers: `model/predict.py --export`, `model/live.py`. Consumers: `/api/forecast*`, the Forecast page.

| File | Contents |
|---|---|
| `model/outputs/forecasts/<issued>.json` | Replay forecast of the default run |
| `model/outputs/forecasts/<run>/<issued>.json` | Replay forecast of another run |
| `.../index.json` | List of issue dates in that folder. A model without it is hidden from the app |
| `model/outputs/forecasts/live.json` | Latest live forecast |

```json
{
  "version": 1,
  "issued": "2015-07-10",
  "station": {"id": "SJCET", "name": "SJCET Palai", "lat": 9.727, "lon": 76.727},
  "model": {"name": "s123_f1.0_s0", "run_id": "s123_f1.0_s0"},
  "days": [
    {"date": "2015-07-11", "tmax_c": 31.7, "tmin_c": 22.7, "tmean_c": 26.5, "dewpoint_c": 25.0,
     "rh_pct": 92.0, "rain_mm": 14.6, "rain_prob": 0.97, "rain_expected": true,
     "observed": {"tmax_c": null, "tmin_c": 23.0, "rain_mm": null, "tmean_c": null, "dewpoint_c": 23.7, "rh_pct": null}}
  ],
  "notes": "..."
}
```

- `issued` is the last day of input data. `days` has one entry per lead day, 1 to 6.
- `rain_prob` is the probability of at least 2.5 mm; `rain_expected` is `rain_prob >= 0.5`.
- `observed` (replay only) is **after the time shift**, so it can differ from the History page for the same date.
- `live.json` has no `observed`. It adds `mode: "live"`, `generated`, `data_through`, `days[].lead_days`,
  `recent` (last 14 days of reanalysis at SJCET, **not** readings) and `inputs` (which sources had data).

In `live.json`, `model.run_id` is `live_<date>` when a refreshed model is in use (`model/refresh.py`).

## 5. `model/outputs/metrics.json`

Producer: `model/export.py`. Consumers: `GET /api/metrics`, the Results page.

| Key | Contents |
|---|---|
| `version`, `horizon`, `test_period`, `local_station` | Settings of the evaluation |
| `models[]` | `name`, `group` (`baseline` or `gnn`), `n_seeds`, `metrics` (day 1), `by_lead[]` (days 1–6), `by_lead_hidden[]` (SJCET's own inputs hidden; stage-3 models only) |
| `ablation[]` | One row per `model`, `local_fraction`, `seed`, `lead`: `tmax_rmse, tmin_rmse, rain_rmse, rh_rmse, rain_accuracy` |
| `by_season[]` | Day-1 scores per `model` and `season`, same score columns |
| `analysis` | From `analysis.json`: `settings, seeds, stuck_share, skill, tests` |

Each metric set is keyed by `tmax_c, tmin_c, rain, tmean_c, td_c, rh_pct`, with `n, rmse, mae, bias, r2` and `mape`
(temperatures and RH) or `hit_rate, false_alarm, accuracy` and, for the GNN, `brier` (rain). `false_alarm` is the share of rain forecasts
that were wrong. Values are averages over seeds.

**Model names are keys.** The web app picks colours and labels by the exact `name` text.

Seasons: Winter Jan–Feb, Pre-monsoon Mar–May, SW monsoon Jun–Sep, NE monsoon Oct–Dec.

## 6. `model/outputs/graph.json`

Producer: `build_dataset.py`. Consumers: `GET /api/graph`, `export.py`.

```json
{"nodes": [{"id": 0, "kind": "power", "region": "coarse", "lat": 6.0, "lon": 68.0},
           {"id": 1068, "kind": "sjcet", "region": "station", "lat": 9.727, "lon": 76.727, "name": "SJCET Palai"}],
 "edges": [[0, 1], [1, 0]]}
```

`kind`: `power`, `gsod`, `sjcet`. `region`: `coarse`, `fine`, `sjcet` (the reanalysis point at the college), `station`.
Edges are `[source, target]` and appear in both directions.

## 7. Prediction arrays

`model/outputs/runs/<run>/local_test_pred.npz`, consumed by `analysis.py`, `export.py` and `GET /api/results/test`:

| Array | Shape | Contents |
|---|---|---|
| `issued`, `dates` | `[n]` | Issue date, and the day-1 target date |
| `pred`, `obs` | `[n, 6, 5]` | Lead day × `tmax, tmin, rain, tmean, td`, physical units, NaN = missing |
| `rain_prob` | `[n, 6]` | Probability of at least 2.5 mm |

`outputs/baselines/<model>_f<fraction>_s<seed>.npz` is the same without `rain_prob`. Archived next-day runs have no
lead-day axis; the API accepts both.

## 8. `model/processed/`

Producer: `build_dataset.py`; `norm.json` is written by the first `wx.Data()`.

| File | Contents |
|---|---|
| `dataset.npz` | `X [days, 1069, 9]` float32 with NaN, `dates`, `vars` (`tmax tmin tmean td rain ps u10 v10 tcc`) |
| `nodes.csv` | `node, id, kind, region, name, lat, lon, elev`, in the order of `X` |
| `graph.pt` | `edge_index`, `edge_attr` (Δx, Δy, distance in 100 km; Δelevation in km) |
| `norm.json` | Mean and standard deviation per variable, reanalysis nodes, training years |
