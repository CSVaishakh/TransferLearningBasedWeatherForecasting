# Model: staged transfer-learning GNN

Forecasts daily weather at SJCET (Palai, Kerala) **6 days ahead** with a graph neural network
trained in three stages: first on regional reanalysis, then on NOAA stations, and finally on the
short digitized SJCET register. The question it answers: does pretraining on data-rich regional
sources help forecast a data-poor station?

## Quick start

Requirements: [uv](https://docs.astral.sh/uv/) and Python 3.11/3.12. Everything runs on CPU
(PyTorch CPU build, PyTorch Geometric).

```bash
cd model
uv sync

# Data
uv run python data/download_power.py      # NASA POWER for every grid node, ~1 h, resumable -> raw/power/
uv run python data/download_gsod.py       # NOAA stations, about an hour, resumable -> raw/gsod/
uv run python data/build_dataset.py       # stack grid + stations + SJCET into processed/dataset.npz

# Training and evaluation (the full experiment, several hours on CPU, resumable)
./run_all.sh                              # SEEDS="0" ./run_all.sh for a quicker single-seed run

# Forecasts
uv run python predict.py 2015-07-10       # print one forecast (JSON), issued on that date
uv run python predict.py --export         # all test-period forecasts -> outputs/forecasts/
uv run python live.py                     # forecast from the latest data -> outputs/forecasts/live.json
```

`run_all.sh` builds the dataset if missing, so `build_dataset.py` only needs running by hand
after changing the data. The web app ([../frontend](../frontend/README.md)) reads the files in
`outputs/`; start it with `./start.sh` from the repo root.

### Input data

| Path | Contents | How to get it |
|---|---|---|
| `raw/power/` | NASA POWER daily point data, 1990–2025 | `data/download_power.py` |
| `raw/gsod/kerala/<year>/<id>.csv`, `kerala_stations.csv`, `isd-history.csv` | NOAA GSOD files for the Kerala box (6 stations are used) | `data/download_gsod.py` |
| `../data/sjcet/sjcet_daily_v2.csv` | The digitized SJCET register (Jul 2010 – Jun 2022; only dates inside the dataset range are used) | `../digitization/assemble.py` |

None of these are in git. File formats: [docs/data-contracts.md](../docs/data-contracts.md). How the current
checkpoints were trained, and what to rebuild after a change: [docs/reproducibility.md](../docs/reproducibility.md).

## Files

| File | Purpose |
|---|---|
| [config.yaml](config.yaml) | Regions, grid steps, variables, train/val/test splits, `horizon`, the local target node |
| [wx.py](wx.py) | Shared code: dataset loading, the `WeatherGNN` model, loss, metrics, RH formula |
| [data/download_power.py](data/download_power.py) | Downloads NASA POWER for every grid node |
| [data/download_gsod.py](data/download_gsod.py) | Downloads NOAA GSOD files and the station list for the Kerala box |
| [data/download_era5.py](data/download_era5.py) | ERA5 download from Copernicus CDS (not used, see below) |
| [data/build_dataset.py](data/build_dataset.py) | Builds the node array and k-NN graph -> `processed/dataset.npz` |
| [train.py](train.py) | Trains one stage (`--stage 1/2/3`, `--init`, `--fraction`, `--seed`, `--run-id`; stage 3 also `--stop-at`, `--cv-year`) |
| [cv.py](cv.py) | Picks the stage-3 fine-tuning length by leave-one-year-out cross-validation over 2011–2014 (2014 alone is atypical in the register, so early stopping on it was unreliable) → `outputs/cv_epochs.json` |
| [run_stage3_cv.sh](run_stage3_cv.sh) | Runs `cv.py`, then every stage-3 run for the chosen number of epochs |
| [baselines.py](baselines.py) | Persistence (and last-reading persistence), climatology, raw reanalysis, XGBoost; saves per-day predictions to `outputs/baselines/` |
| [analysis.py](analysis.py) | Full-data robustness checks: mean ± sd over seeds, skill scores, scores on the days persistence covers and without stuck-thermometer days, block-bootstrap and Diebold–Mariano tests → `outputs/analysis.json` |
| [export.py](export.py) | Collects all runs into `outputs/metrics.json`, `graph.json` and figures |
| [predict.py](predict.py) | Replay forecasts for past issue dates |
| [live.py](live.py) | Live forecast from the newest NASA POWER and NOAA SSOD data |
| [refresh.py](refresh.py) | The automatic update: newest data, live forecast, monthly retraining with a comparison before the new model is used ([below](#automatic-update)) |
| [update_data.py](update_data.py), [sources.py](sources.py) | Download the days after 2025 (NASA POWER, NOAA SSOD) to `raw/recent/` |
| [score_live.py](score_live.py) | Compares the retrained model with the one in use, on months neither was trained on |
| [install_timer.sh](install_timer.sh) | Runs `refresh.py` daily |
| [run_all.sh](run_all.sh) | Full experiment: dataset, stages 1–2, then `run_stage3.sh` |
| [run_stage3.sh](run_stage3.sh) | Everything after stage 2, from existing `s1`/`s12` checkpoints: baselines, `run_stage3_cv.sh`, analysis, export, replay forecasts |
| [run_climfill.sh](run_climfill.sh) | Side experiment (incomplete): stage-3 runs with SJCET climatology fed in place of missing readings. Stops early on 2014, so not comparable with the main ablation |

## Changes from the original plan

| Plan | Implemented | Why |
|---|---|---|
| ERA5 from Copernicus CDS | **NASA POWER** daily point data (MERRA-2 based reanalysis) | CDS requests sat in the queue for over an hour without starting. POWER returns 36 years per point in ~4 s with no API key. `data/download_era5.py` still works if ERA5 is needed later. |
| Kerala fine grid at 0.25° | 0.5° | POWER's native resolution |
| SJCET as the stage-3 target | **SJCET** (digitized register; the published models use Jul 2010 – Dec 2016) | Earlier runs used the COCHIN NOAA station (`43353099999`) as a stand-in. Set `local.node_id` back to it in `config.yaml` to reproduce them. |
| Forecast 1–3 days ahead | **6 days** (`horizon` in `config.yaml`) | NASA POWER publishes ~3 days late, so 6 lead days are needed for a live forecast to reach today plus the next two days. |

## Graph

1,069 nodes:
- 1,062 reanalysis nodes: 962 at 1° over India, 99 at 0.5° over Kerala and 1 at SJCET's location
- 6 NOAA GSOD stations: Bangalore, Coimbatore, Mangalore, Thiruvananthapuram, Kozhikode, Cochin
- 1 SJCET node

Each node connects to its k = 8 nearest neighbours (edges made symmetric). Edge features are the
lat/lon offset, distance and elevation difference.

**Inputs per node:** the last 7 days of 9 variables (tmax, tmin, tmean, dewpoint, rain, surface
pressure, u10, v10, cloud), their missing-value masks, lat/lon/elevation, node type and day of year.

**Outputs per node and lead day (t+1 … t+6):** tmax, tmin, rain (log1p), tmean, dewpoint and
the probability of rain ≥ 2.5 mm. **Relative humidity is not predicted directly.** It is
calculated from the forecast tmean and dewpoint with the Magnus formula (`wx.rh_from`).

**Model:** MLP encoder → 4 × (GATv2 message passing + feed-forward, residual) → MLP decoder.
About 0.4 M parameters, trains on CPU. The decoder emits one block of outputs per lead day from
the same 7-day input window, and the loss averages over lead days.

## Training stages

| Stage | Data the model sees | Loss on |
|---|---|---|
| 1 | reanalysis nodes only | all reanalysis nodes |
| 2 | + NOAA stations | Kerala 0.5° nodes (weight 1), stations (2), India 1° nodes (0.1) |
| 3 | + SJCET (a fraction of its training months) | SJCET only, on its 4-hop subgraph |

SJCET is hidden in stages 1 and 2. Splits are the same in every stage:
**train 1990–2013, validation 2014, test 2015–2016**.

Stage 3 is run as an ablation: three strategies (from scratch, 1→3, 1→2→3) × four fractions of
SJCET's training months (10%, 25%, 50%, 100%) × three seeds. Run IDs follow
`<strategy>_f<fraction>_s<seed>`, e.g. `s123_f0.25_s0`. Checkpoints from earlier configurations
(next-day only, or without tmean/dewpoint outputs) still load: `wx.load_weights` copies the old
outputs into the new ones and the rest are learned during the next stage.

### Choosing the stage-3 training length

Stage 3 adapts within a few epochs, so when it stops matters. Stopping on the 2014 validation loss was
unreliable because 2014 is atypical in the register: Tmax averages 1.7 °C above the nearest reanalysis node,
against 2.4–6.2 °C in 2010–2013. Two of three seeds stopped after one epoch, which left a Tmin warm bias.

`cv.py` now picks the epoch count by leave-one-year-out cross-validation over 2011–2014, and the final
models train on 2010–2013 for exactly that long:

| Epochs | 10% | 25% | 50% | 100% |
|---|---|---|---|---|
| From scratch | 4 | 2 | 1 | 5 |
| 1→3 | 3 | 2 | 2 | 2 |
| 1→2→3 | 3 | 2 | 2 | 2 |

Effect on the 2015–2016 test scores (day 1, all training months, 3 seeds):

| Model | Tmax, stopped on 2014 | Tmax, cross-validated | Tmin, stopped on 2014 | Tmin, cross-validated |
|---|---|---|---|---|
| From scratch | 2.37 ± 0.49 | 2.18 ± 0.16 | 1.93 ± 0.50 | 2.01 ± 0.43 |
| 1→3 | 1.47 ± 0.04 | 1.45 ± 0.03 | 1.30 ± 0.17 | 1.15 ± 0.05 |
| 1→2→3 | 1.52 ± 0.08 | 1.49 ± 0.06 | 1.38 ± 0.26 | 1.16 ± 0.08 |

The test years are not used in the selection, but the procedure was changed after the first test scores had
been seen.

## SJCET data handling

`data/build_dataset.py` adds `data/sjcet/sjcet_daily_v2.csv` as one station node:
- **08:30 reading convention:** register rain and Tmax on date D are moved to D-1; Tmin stays on D.
- **Dewpoint** is computed from the 08:30 dry/wet bulb; tmean = (Tmax + Tmin) / 2.
- **Dropped:** values flagged `suspect`, and rain read after an unread day (weekend gauge accumulation).

That leaves training data for July 2010 – 2013 (716 temperature days, 249 rain days),
validation 2014 and test 2015–2016.

## Results

SJCET test period 2015–2016, all training months, RMSE, mean over three seeds (from `outputs/metrics.json`):

| Model | Tmax °C day 1 | Tmin °C day 1 | Rain mm day 1 | Rain/no-rain acc. day 1 | Tmax °C day 6 | Tmin °C day 6 |
|---|---|---|---|---|---|---|
| GNN from scratch (SJCET only) | 2.18 | 2.01 | 20.7 | 0.63 | 2.05 | 1.53 |
| GNN pretrained 1→3 | 1.45 | 1.15 | 20.7 | 0.62 | **1.61** | 1.29 |
| GNN pretrained 1→2→3 | 1.49 | 1.16 | **20.6** | 0.63 | 1.67 | 1.29 |
| XGBoost (station + nearest grid) | 1.47 | 1.04 | 21.4 | 0.55 | 1.66 | 1.26 |
| Climatology | 1.92 | 1.24 | 21.4 | 0.51 | 1.89 | **1.23** |
| Persistence ("same as today"), fewer days | **1.12** | **0.90** | 30.1 | **0.75** | 1.71 | 1.33 |

- **Pretraining is a large, significant gain** over training from scratch at every lead day (block bootstrap).
- **It makes SJCET learnable from little data.** With 10% of its training months, pretrained models reach
  Tmax 1.8–1.9 / Tmin 1.3–1.4 °C, against 2.3 / 1.4 °C for XGBoost and 4.4 / 3.2 °C from scratch (where one
  seed diverges).
- **With all the data the GNN is level with XGBoost**, not better: no difference is significant on all test days.
  On Tmin it is no better than climatology either.
- **Stage 2 does not help at full data.** 1→2→3 is 0.03–0.06 °C worse than 1→3 on Tmax and equal on Tmin.
- **Persistence is hard to beat on temperature at day 1.** The register holds whole degrees and
  its readings often repeat, so "tomorrow = today" is very strong. From day 4 the pretrained GNNs are level
  with it. Persistence can only be scored on days that follow a reading, so it covers fewer days (359 of 483).
- **RH is not meaningful at SJCET.** It is derived from the tmean output, but the register has
  no true daily mean, only (Tmax + Tmin) / 2 from fewer days. The tmean output is biased by
  about −2.3 °C.

The archived next-day (H = 1) results are in `outputs_h1/`.

## Improvement experiments (register v2)

`improve.sh` tests four ways to improve the 1→3 model, on register v2 (`processed_v2/` → `outputs_v2/`; the
published `processed/` and `outputs/` are not touched):

| Arm | `train.py` option | Idea |
|---|---|---|
| `base_` | none | The published setup, retrained on register v2 |
| `gate_` | `--gate` | Persistence gate: the output is blended towards SJCET's latest reading, with a learned weight |
| `frz_` | `--freeze 4` | Fine-tune only the feed-forward layers, norms and decoder |
| `ext_` | `--extra-local 2017-01-01:2020-12-31` | Also fine-tune on the 2017–2020 register |
| combinations | | `gate_frz_`, `gate_ext_`, `frz_ext_`, `gate_frz_ext_` |

Each arm gets its epoch count from `cv.py` (folds 2011–2014), then 3 seeds. `stack.py` then combines each arm with
XGBoost and persistence, using weights fitted on 2014 only. `improve_report.py` writes `outputs_v2/improve.json`.
It recommends the arm with the lowest CV loss, never the best test score. Test periods: 2015–2016 (as published)
and `test2`, January 2021 – June 2022, which no arm trains on.

```bash
./improve.sh >> outputs_v2/improve.log 2>&1    # about 2 hours; resumable
```

**Results (run 2026-12-28, `outputs_v2/improve.json`).** These are not part of `metrics.json`, the app or the
paper. Day-1 RMSE in °C, Tmax / Tmin, mean of 3 seeds:

| Forecast | Test 2015–2016 | Test2 2021–2022 |
|---|---|---|
| `base_` (published setup, register v2) | 1.43 / 1.10 | 1.49 / 1.09 |
| `gate_` | 1.12 / 0.87 | 1.24 / 0.98 |
| `frz_` | 1.45 / 1.10 | 1.43 / 1.12 |
| `ext_` | 1.49 / 1.15 | 1.44 / 1.12 |
| **`gate_ext_`** (lowest CV loss, so the recommended arm) | 1.16 / 0.89 | 1.21 / 1.00 |
| Stack of `gate_ext_` + XGBoost + persistence | **1.12 / 0.87** | **1.17** / 0.97 |
| XGBoost with the extra years (`xgboost_x`) | 1.21 / 0.98 | 1.29 / **0.83** |
| Persistence, days with a reading today only | 1.12 / 0.90 | 1.19 / 1.01 |

- **The gate is the large gain:** day-1 Tmax 1.43 → 1.16 and Tmin 1.10 → 0.89 against `base_` (significant on
  days 1–2 of 2015–2016 and for Tmax at every lead day of test2).
- **Extra years help XGBoost more than the GNN.** Alone they do not improve the GNN on 2015–2016.
- **Freezing layers changes little.**
- **The stack** puts most day-1 weight on persistence (0.7–0.8) and XGBoost. It beats persistence at every lead
  day on both test periods, significantly, also on the days persistence covers. Its edge over XGBoost is
  significant only on some lead days.

**Stopping and resuming:** stop it at any time (kill `improve.sh` and its `train.py`). Running the same command
again skips every finished CV fold (`outputs_v2/cv/*/log.csv`) and run (`outputs_v2/runs/*/result.json`), and redoes
the one that was cut off. Append to the log with `>>` to keep the earlier part.

## Live forecasts

`live.py` makes a forecast from the latest data:
1. Finds the reanalysis nodes in SJCET's 4-hop neighbourhood (the only nodes that affect its output).
2. Fetches recent NASA POWER data for them and the latest NOAA SSOD files for the stations (GSOD ended in August 2025).
3. Issues the forecast from the last complete day, so today is usually lead day 4.
4. Writes `outputs/forecasts/live.json`, including the last 14 days of reanalysis at SJCET.

The SJCET register has no readings after June 2022, so SJCET's own inputs are empty and the live
forecast relies on regional data. The model saw such gaps on every weekend and holiday during
training. The Results page's "live-like test" scores the models under the same conditions.

Options: `--run <run-id>` (default: the model kept by `refresh.py`, else `s123_f1.0_s0`), `--workers N` (parallel downloads).
The web app's **Refresh with latest data** button runs this script.

## Automatic update

```bash
./install_timer.sh                     # run it every day (systemd user timer); --remove to stop
uv run python refresh.py               # run it now
uv run python refresh.py --status      # how far the data reaches, model in use, last comparisons
```

Every day `refresh.py` fetches the newest NASA POWER and NOAA days and remakes the live forecast. Every 30 days it
also retrains: it rebuilds the dataset, continues stage 2 (region + stations) from the model in use, and fine-tunes
stage 3 on SJCET. Settings are in the `live` block of `config.yaml`.

**More data does not always give a better model**, so the new one has to earn its place. Both are scored on
data neither was trained on:

| Check | Data | Rule |
|---|---|---|
| Region | Kerala grid and NOAA stations, every 5th month since January 2017 (moves through all seasons) | lower loss |
| SJCET | 2014 and the same check months of 2017–2020, with SJCET's own inputs hidden as in a live forecast | at most 1% worse than the best so far |

If either fails, the old model stays. Every comparison is kept in `outputs_live/history.jsonl`, and the previous
model in `outputs_live/champion_old/`.

- **What cannot improve this way:** SJCET itself. The register ends in June 2022, so new data only teaches the model
  about the region. If more register pages are transcribed and `assemble.py` is run, the next retraining uses them.
- **NOAA ended GSOD in August 2025.** `sources.py` continues 5 of the 6 stations from its successor, SSOD, and
  corrects the max/min offset. Coimbatore has no successor and counts as missing.
- **The published results are separate.** Nothing here writes to `processed/`, `outputs/runs/` or `metrics.json`.
  2014–2016 and January 2021 – June 2022 are never trained on.
- **Memory:** training and a forecast do not fit together, so while a retraining runs the app's refresh button
  reports that an update is running.

## Outputs

| Path | Contents |
|---|---|
| `outputs/metrics.json` | All models: overall, per lead day and per season (means over seeds), ablation, significance tests |
| `outputs/cv_epochs.json` | Stage-3 epoch counts chosen by `cv.py`, with the loss curve of every fold |
| `outputs/ablation.csv` | Every stage-3 run × fraction × seed × lead day |
| `outputs/baselines.json` | Baseline scores |
| `outputs/graph.json` | Nodes and edges for the frontend map |
| `outputs/forecasts/<date>.json` | Replay forecasts for the default model; other models in `outputs/forecasts/<run>/` |
| `outputs/forecasts/live.json` | Latest live forecast |
| `outputs/figures/` | `ablation.png`, `test_timeseries.png`, `graph_map.png` |
| `outputs/runs/<run>/` | `best.pt` checkpoint, `log.csv` training log, `result.json`, `local_test_pred.npz` |
