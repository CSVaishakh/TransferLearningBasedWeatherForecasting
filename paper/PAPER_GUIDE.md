# Guide to writing the paper

The facts the paper needs in one place: what the project is, how each part works, which tools it uses, what the
results are and what they do and do not support. Use it when writing or revising `paper.tex` and `sections/`.

**Working title:** *Historical Weather Data Digitization and Staged Transfer Learning for Data-Efficient Local
Weather Forecasting*. Format: IEEE conference (`IEEEtran`). Build: `cd paper && latexmk -pdf paper.tex`.

**Authors:** C S Vaishakh, Elisha Anto, Jeffin James Mathew, Rahul Sarang (students) and Neethu Tom (guide).
Department of Artificial Intelligence and Data Science, St. Joseph's College of Engineering & Technology (SJCET),
Palai, Kerala. B.Tech final-year project.

> **Numbers.** Every number below comes from the repository as of December 2026. Before submitting, check each one
> against its source: `model/outputs/metrics.json`, `analysis.json`, `ablation.csv`, `cv_epochs.json`, or the
> output of `digitization/assemble.py`. Do **not** take numbers from the Phase 1 report (`Report/`). It holds older,
> single-seed scores.

---

## 1. The story in five sentences

1. For about twenty years, SJCET staff have read a small weather station at around 08:30 on working mornings and
   written the readings in paper registers. No model can use a paper record.
2. We digitized the register and checked every page against physical limits and the observers' own monthly rain
   totals.
3. Even digitized, the record is short (a few years, with weekends and holidays blank). A neural weather model
   trained on it alone overfits.
4. So we pretrain a graph neural network on decades of regional reanalysis (stage 1) and on NOAA stations
   (stage 2), then fine-tune it on the campus register (stage 3).
5. **Research question:** does pretraining on data-rich regional sources reduce how much local data a station
   needs, and where does it stop helping?

**Contributions** (keep to these):
- A quality-flagged digital record of the SJCET register, with a reproducible checking method. Rain sums are
  compared with the written totals, and doubtful values are flagged rather than dropped.
- A three-stage transfer-learning setup (region → stations → one station) on a single heterogeneous graph. It uses
  free data and runs on a laptop CPU.
- An honest evaluation: three seeds, four data fractions, four baselines, paired significance tests, a
  stuck-thermometer check and the negative results.
- A finding about method: on a short archive, cross-validating the fine-tuning length avoids a bias that early
  stopping on one atypical validation year leaves behind.
- A working demo app with live six-day forecasts.

---

## 2. Study site and data

| Item | Value |
|---|---|
| Site | SJCET campus, Choondacherry, Palai, Kottayam district, Kerala. 9.727° N, 76.727° E, about 60 m (approximate). Foothills of the Western Ghats; two monsoons |
| Instruments | Dry-bulb, wet-bulb, maximum and minimum thermometers; rain gauge (cm) |
| Reading time | About 08:30 IST on working days. Weekends and holidays are blank |
| Register used in the paper (v1) | July 2010 – December 2016: 78 monthly sheets, scanned as one PDF |
| Register v2 (new, not in the paper yet) | July 2010 – June 2022. 2010–2016 read a second time; 2017–2022 transcribed from phone photos. See §3.4 |
| Regional reanalysis | NASA POWER daily point data (MERRA-2 based), 1990–2025. 1° grid over India (6–37° N, 68–98° E), 0.5° grid over Kerala (8–13° N, 74–78° E), plus one point at SJCET |
| Reanalysis variables (9) | Tmax, Tmin, Tmean, dewpoint, rain (corrected precipitation), surface pressure, u10, v10, cloud amount |
| Stations | 6 NOAA GSOD stations (via the Integrated Surface Database): Bangalore, Coimbatore, Mangalore, Thiruvananthapuram, Kozhikode, Cochin. Stations under 50% complete are removed. None is closer than about 50 km to Palai |
| Splits (all stages) | Train 1990–2013, validation 2014, test 2015–2016 |

**Changes from the original plan** (worth one sentence in the paper):
- ERA5 → NASA POWER. The Copernicus CDS queue was too slow; POWER returns 36 years per point in seconds, with no key.
- Kerala grid 0.25° → 0.5°, POWER's native resolution.
- Horizon 1–3 days → 6 days. POWER is published about 3 days late, so 6 lead days are needed for a live forecast to
  reach today and the next two days.

---

## 3. Part 1: digitization

### 3.1 Method

1. **Manual transcription.** Each cell was typed exactly as written, one CSV per month. The year, month, column
   order and written monthly total go in a header line, because the column layout changes: before 2012, rain comes
   right after time.
2. **Automatic checks** (`digitization/check_transcripts.py`):
   - every calendar day is present;
   - values are within physical ranges (dry 15–40, wet 13–40, min 14–30, max 22–41 °C, rain 0–40 cm);
   - wet bulb ≤ dry bulb, and min < max;
   - the daily rain sums to the written monthly total.
3. **Resolve failures** by zooming into the scan, to decide whether the typist or the observer made the error.
4. **Assembly** (`digitization/assemble.py`): one row per calendar day, rain converted to mm, RH computed from the
   dry/wet bulbs, and a `qc_flag` (`ok` / `suspect`) with a `qc_note` on each row.
   - **Suspect** means one of: the observer's remark marks an overwritten or doubtful value; a physical check fails;
     the rain may cover earlier unread days; or the month misses its written total.
   - Suspect values are **kept, not deleted**.
   - **A blank is missing, never zero**, above all for rain.

### 3.2 OCR was tried and rejected

- Zero-shot TrOCR on 150 labelled cells: at best 35.3% of cells read exactly (CER 0.48).
- A GloSAT table-detection model was also set up, CPU-only in Docker.
- Fine-tuning needed a GPU we did not have. For 78 pages, typing by hand with automatic checks was faster and more
  accurate.
- This is a negative result worth stating. Future work: use the hand transcripts as OCR training labels.

### 3.3 Register v1 numbers (used in the paper)

| Item | Value |
|---|---|
| Calendar days | 2,376 (July 2010 – December 2016) |
| Days with a reading | 1,549 (65%) |
| `ok` / `suspect` | 1,095 / 454. Most suspects come from monthly rain mismatches, which affect rain, not temperature |
| Months matching the written rain total (±0.1 cm) | 59 of 78. Six mismatching months were re-checked: the typed digits matched the scan, so the observers' arithmetic was wrong |
| Quirks | Min/max column headers swap on 20 June 2011. The daily sheets for November–December 2012 are blank, although summary totals exist. The max thermometer sticks on one whole degree for weeks (e.g. 34 °C through January 2013), a sign of missed resets |

### 3.4 Register v2 and Covid-19 gaps (new; decide whether to include)

Details: [`docs/sjcet-gaps.md`](../docs/sjcet-gaps.md).

**Contents**
- 2010-07 – 2016-12 read a second time from the scans, independently of v1. The two readings agreed on 99.5% of
  cells; disagreements that mattered were settled on the scan (99.7% agreement after). This is a usable consistency check for
  the paper, but both readings were made the same way, so it is not an independent error rate.
- 2017-01 – 2022-06 transcribed from phone photos in the same way.
- February 2018 has no daily page.
- 4,383 calendar days in total. 100 of 143 months match their written rain total, 40 do not, and three have no
  written total (Nov and Dec 2012 are blank pages; Feb 2019 has no total).

**Covid-19 closures**
- 7 March – 13 September 2020. Only occasional visits; one reading covers 73 days.
- 20–26 January 2021.
- 28 April – 30 June 2021.
- 15 January – 6 February 2022.

The rain gauge also overflows in very heavy rain. October 2021 notes 25 cm "above" its total.

**Gap handling** (`digitization/fill_gaps.py`). The output is a separate file with a source flag on every value.
- **Temperature:** register = a + b·POWER + a monthly offset. For Tmax, the mean error of observed days within
  90 days is added, because the register reads about 1.2 °C warmer after 2016.
  - Held-out scores on 2017–2022: Tmax RMSE 1.63 °C, with a 30-day gap simulated around each scored day. Tmin RMSE
    1.15 °C.
  - For comparison: climatology 2.11 / 1.34 °C, raw POWER 4.67 / 1.47 °C.
- **Rain:**
  - Readings that cover up to 14 days are shared out in proportion to POWER daily rain, keeping the gauge total.
  - Longer gaps get POWER rain × a monthly register/POWER ratio (1.2–4.6). POWER greatly underestimates Palai's rain.
- Filled values must never be used to score a forecast.

**If v2 goes in the paper,** put it in the digitization section and future work. The model results all use v1
and the 2015–2016 test years, so v2 changes none of them. Using 2017–2022 as a second test period would need the
dataset rebuilt.

---

## 4. Part 2: forecasting

### 4.1 Preparing the register for the model (`model/data/build_dataset.py`)

- **08:30 convention.** Rain and Tmax written on date D belong to D−1 (the previous 24 hours, and the previous
  afternoon's maximum). Tmin stays on D. The CSV keeps the written date, and the shift happens only here.
- **Dewpoint** comes from the dry and wet bulbs with the psychrometric equation at 1005 hPa, then the Magnus
  inversion (paper Eq. 1). **Tmean** = (Tmax + Tmin) / 2.
- **Dropped:**
  - rain on every `suspect` row;
  - temperatures on `suspect` rows only when the doubt is about a reading;
  - rain read after an unread day, because it holds several days.
- **Left for training (July 2010 – 2013):** 716 temperature days and 249 rain days. Validation is 2014, and the
  test period is 2015–2016.

### 4.2 The graph

| Node group | Count | Role |
|---|---|---|
| Reanalysis, India 1° | 962 | Coarse context (loss weight 0.1 in stage 2) |
| Reanalysis, Kerala 0.5° | 99 | Fine grid around the target |
| Reanalysis point at SJCET | 1 | The reanalysis value at the campus |
| NOAA GSOD stations | 6 | Observations (loss weight 2 in stage 2) |
| SJCET register | 1 | Hidden in stages 1–2; the only loss node in stage 3 |
| **Total** | **1,069** | k = 8 nearest neighbours (great-circle), made symmetric: **8,884 directed edges** |

- **Edge features:** east–west offset, north–south offset, distance and elevation difference.
- **Why a graph:** coarse grid, fine grid, irregular stations and one campus station sit together without
  interpolating onto a common grid.

### 4.3 Inputs and outputs

- **Inputs per node:**
  - 7 days × 9 variables, standardized with stage-1 training statistics, with rain as log(1+x);
  - a 7×9 missing-value mask (missing inputs are 0 with the mask bit on);
  - latitude, longitude, elevation and source type;
  - sin/cos of the target day of year.
- **Outputs per node, for each of lead days 1–6:** Tmax, Tmin, Tmean, dewpoint, log(1+rain), and a logit for rain
  ≥ 2.5 mm (the India Meteorological Department's rainy-day threshold).
- **Relative humidity is not predicted.** It is derived afterwards from Tmean and dewpoint (Magnus formula).
- Target order in every prediction array: `tmax, tmin, rain, tmean, td`. The rain logit is separate.

### 4.4 Architecture (`model/wx.py`, `WeatherGNN`)

- **Encode–process–decode,** as in GraphCast.
  - Encoder: a 2-layer MLP into a 128-dimensional node state.
  - Processor: 4 pre-norm residual blocks, each GATv2 (4 heads, uses edge features) → feed-forward, with LayerNorm
    and dropout 0.1.
  - Decoder: an MLP that outputs **all six lead days at once**, from the same window. There is no autoregressive
    rollout, so errors do not build up across steps.
- About **0.4 M parameters**. Trains on CPU.
- **Loss:** masked, node-weighted MSE on the regression targets, plus 0.5 × BCE on rain occurrence (positive-class
  weight 2). Missing targets give zero gradient (paper Eq. 5).

### 4.5 Staged training (`model/train.py`)

| Stage | Data seen | Loss on | Epochs, learning rate |
|---|---|---|---|
| 1 | Reanalysis nodes | All reanalysis nodes | 4 epochs, lr 1e-3 |
| 2 | + 6 stations | Kerala grid ×1, stations ×2, India grid ×0.1 | 4 epochs, lr 3e-4 |
| 3 | + SJCET (a fraction φ of its training months) | SJCET only, on its 4-hop subgraph | 1–5 epochs of a 25-epoch schedule; lr 1e-4 (1e-3 from scratch) |

**Training settings**
- Optimizer: AdamW, weight decay 1e-4, gradient clipping 1.0, one-cycle learning rate with 10% warm-up.
- Batches: 16 random days, up to 150 batches per epoch. Stages 1–2 keep the best validation epoch (patience 4).
- Four message-passing layers mean SJCET only sees nodes up to 4 hops away. Training stage 3 on that subgraph cut an
  epoch from about 400 s to 12 s.

**Ablation**
- 3 strategies: from scratch, 1→3 and 1→2→3.
- 4 fractions of SJCET training months: 10, 25, 50 and 100%, sampled as whole months.
- 3 seeds each.
- Run IDs look like `s123_f1.0_s0`. The default model is `s123_f1.0_s0`.

### 4.6 Choosing the fine-tuning length (`model/cv.py`): a key methodological point

- Stage 3 adapts in a few epochs, so the stopping point matters.
- Early stopping on 2014 was unreliable because **2014 is atypical** in the register. Its Tmax averages only 1.7 °C
  above the nearest grid node, against 2.4–6.2 °C in 2010–2013.
- Early stopping halted at epoch 1 in 7 of 8 pretrained settings, leaving a +0.6 to +0.7 °C warm bias in Tmin.
- Fix: leave-one-year-out cross-validation over 2011–2014 picks the epoch count, then the final model trains on
  2010–2013 for exactly that long. This chose 2 epochs for the pretrained models (3 at 10% data) and 1–5 from scratch.
- **Disclose this:** the switch was made after test scores had been seen, although the test years were not used in
  the choice. Report both sets of numbers (model/README.md has the table).

### 4.7 Baselines and evaluation (`model/baselines.py`, `model/analysis.py`)

**Baselines.** Every trainable baseline uses the same subset of SJCET months as the GNN it is compared with.
- **Persistence:** today's reading for all six lead days.
- **Climatology:** day-of-year mean over the training months, smoothed over ±15 days.
- **XGBoost:** 300 trees, depth 5, learning rate 0.05, one model per target and lead day. Inputs: 7 days of SJCET's
  5 variables, 7 days of the nearest grid node's 9 variables, and day of year.
- **GNN from scratch:** same architecture, random initialization.
- The nearest reanalysis value is reported too. It is not a forecast; it only shows the offset between grid and
  station.

**Day subsets**
- *All test days* with a target value.
- *Common:* days where persistence exists (359 of 483). Persistence needs a reading on the issue day.
- *Last-reading persistence:* carries forward the latest reading, up to 7 days back.
- *Clean:* drops days inside runs of five or more identical thermometer readings (the stuck thermometer).

**Metrics:** RMSE and MSE skill score per lead day, bias, R², and rainy-day accuracy (≥ 2.5 mm). Results are the mean
± sd over 3 seeds.

**Significance**
- Per-day squared errors are averaged over seeds.
- Paired moving-block bootstrap: 5,000 resamples of 7-day blocks, with a 95% CI on the RMSE difference.
- Diebold–Mariano test with Newey–West variance (lag 6) and the Harvey correction.
- A difference counts as significant only when the bootstrap CI excludes 0.

---

## 5. Results (test 2015–2016, mean of 3 seeds)

### 5.1 Main table, day 1, all SJCET training months (RMSE)

| Model | Tmax °C | Tmin °C | Rain mm | Rain/no-rain accuracy | Tmax °C day 6 | Tmin °C day 6 |
|---|---|---|---|---|---|---|
| GNN from scratch | 2.18 ± 0.16 | 2.01 ± 0.43 | 20.7 | 0.63 | 2.05 | 1.53 |
| GNN 1→3 | **1.45 ± 0.03** | 1.15 ± 0.05 | 20.7 | 0.62 | **1.61** | 1.29 |
| GNN 1→2→3 | 1.49 ± 0.06 | 1.16 ± 0.08 | **20.6** | 0.63 | 1.67 | 1.29 |
| XGBoost | 1.47 | **1.04** | 21.4 | 0.55 | 1.66 | 1.26 |
| Climatology | 1.92 | 1.24 | 21.4 | 0.51 | 1.89 | **1.23** |
| Persistence (common days only) | *1.12* | *0.90* | 30.1 | *0.75* | 1.71 | 1.33 |

### 5.2 Paired differences (A − B, RMSE °C; bold in `tables/t7` = significant)

- **1→3 − scratch:** Tmax −0.74 (day 1) / −0.45 (day 6); Tmin −0.89 / −0.25. Significant at every lead day.
- **1→2→3 − 1→3:** Tmax +0.04 / +0.06, significant. Tmin about 0.
- **1→3 − XGBoost:** none significant. Tmin day 1 is +0.11, with the CI just including 0.
- **1→3 − climatology:** Tmax −0.48 / −0.28, significant. Tmin −0.09 (day 1), not significant.
- **1→3 − persistence (common days):** day 1 Tmax +0.29 and Tmin +0.25, so persistence is better. On day 6 Tmax is
  −0.15, but the Diebold–Mariano p = 0.06.

### 5.3 Data efficiency (Tmax, day 1)

| Fraction of SJCET months | 1→3 | 1→2→3 | XGBoost | Climatology | Scratch |
|---|---|---|---|---|---|
| 10% | 1.79 ± 0.12 | 1.91 ± 0.17 | 2.34 ± 0.31 | 2.35 ± 0.13 | 4.42 ± 3.49 (one seed diverged) |
| 25% | 1.52 | 1.52 | 1.88 | | |
| 100% | 1.45 | 1.49 | 1.47 | 1.92 | 2.18 |

- For Tmin, pretraining helps little: at 10%, 1→3 and climatology are both 1.26 °C.
- The reduced fractions were **not** bootstrap-tested. Report them as three-seed means.

### 5.4 Other results

- **Fine-tuning is needed.**
  - The nearest grid node reads about 3.9 °C below the campus Tmax. Pretrained models without stage 3 score
    3.4–3.5 °C.
  - Stage 3 removes the Tmax bias and cuts the Tmin bias to about +0.3 °C.
- **Stuck thermometer.**
  - 19% of Tmax and 45% of Tmin test days sit in runs of five or more identical readings.
  - On the clean subset, day-1 RMSE rises: 1→3 to 1.52 / 1.27, XGBoost to 1.57 / 1.18 and persistence to
    1.23 / 1.13 °C.
  - The ranking does not change.
- **Live-like test** (SJCET inputs hidden, as in live use after 2016):
  - 1→3 Tmax day 1 goes from 1.45 to 2.02 °C, worse than climatology (1.92).
  - Tmin hardly changes (1.15 → 1.12 °C).
- **Seasons** (1→2→3, day 1):
  - Temperature error is lowest from June to December and highest in January–February (Tmax 1.85, Tmin 1.50 °C).
  - Rain error peaks in March–May (30.1 mm), the season of convective storms.
- **Rain** is poor for every model:
  - the GNNs get 62–63% rainy-day accuracy, against 75% for persistence and 77% for raw reanalysis;
  - rain RMSE barely improves on climatology.
- **Reproducibility:** re-running the Phase 1 evaluation on a second machine gave the same scores to two decimals.

---

## 6. What the paper may and may not claim

**Supported. Say these:**
- Pretraining beats training from scratch, by a large margin, significantly, at all six lead days. It also reduces
  seed-to-seed variance.
- Pretraining helps most for Tmax when local data is scarce (10–25% of months). There it has the lowest mean Tmax
  error of all methods (three-seed means; not significance-tested).
- Cross-validating the fine-tuning length removed the warm bias that early stopping on 2014 left.
- Checking rain against the written monthly totals is an effective quality check. Zero-shot OCR is not usable on
  this register.

**Not supported. Do not write these** (in the paper, the report or the app):
- ✗ "The GNN beats XGBoost." They are level; no difference is significant.
- ✗ "Stage 2 (NOAA stations) helps." At full data it is slightly worse than 1→3.
- ✗ "The GNN beats persistence on day 1." Persistence wins on day 1 on the common days; the pretrained GNNs only match it from day 4.
- ✗ "The GNN beats climatology on Tmin." The difference is not significant.
- ✗ Any claim about rain skill.
- ✗ Any claim about RH accuracy at SJCET. RH is derived from Tmean, and the register's Tmean is only
  (Tmax + Tmin) / 2, biased by about −2.3 °C.
- ✗ Any claim that the method transfers to other stations. Untested.

**Limitations to state plainly:**
- One site.
- A small test set (a few hundred weekday readings).
- Readings in whole degrees.
- A stuck maximum thermometer.
- 2014 was an atypical validation year.
- The 6 NOAA stations are all at least 50 km away.
- The register stops in 2016 in the model data, so live forecasts run without local inputs.

---

## 7. Technology stack

| Layer | Tools |
|---|---|
| Language and environments | Python 3.11/3.12, each part its own [uv](https://docs.astral.sh/uv/) project; TypeScript |
| Digitization | pandas, numpy, openpyxl (Excel output); OCR experiments with Hugging Face TrOCR and GloSAT table detection (Docker, CPU) |
| Data download | NASA POWER REST API (daily point data); NOAA GSOD/ISD files; `cdsapi`, xarray and netCDF4 for ERA5 (written, not used) |
| Model | PyTorch (CPU build), PyTorch Geometric (GATv2Conv), scikit-learn, XGBoost, matplotlib |
| Statistics | Our own block bootstrap and Diebold–Mariano test (`model/analysis.py`) |
| Backend | FastAPI (serves files from disk; runs `live.py` for a refresh) |
| Frontend | React 19, Vite 6, TypeScript 5.8, React Router, Recharts (charts), Leaflet / react-leaflet (graph map) |
| Paper | LaTeX `IEEEtran`, TikZ for figures 1–2, matplotlib for figures 4–5 (`paper/scripts/make_figures.py`) |
| Hardware | One laptop CPU, about 7.6 GB RAM, under WSL2. No GPU |

---

## 8. Section-by-section outline

| Section | Contents | Floats |
|---|---|---|
| Abstract (~250 words) | Problem, data, method, the headline result (1.45 / 1.15 °C; 32–43% below scratch), the data-efficiency result, the honest limits | — |
| I. Introduction | Palai's terrain and monsoons; the paper register as an untapped resource; neural weather models need decades of data; transfer learning (Bris as the closest prior work); research question; contributions; outline | Fig. 1 pipeline |
| II. Literature survey | Data rescue (Hawkins); table and handwriting recognition (Singh & Middleton, Raja, CascadeTabNet, PubTables, TrOCR); global ML forecasting (Pangu, GraphCast, FuXi); regional transfer (Bris); transfer-learning review (Pal & Dutta) | Table I |
| III. Methodology | Digitization (§3 here); preparing the register (§4.1); data and graph (§4.2); model (§4.3–4.4, Eq. 2–5); staged training (§4.5); fine-tuning length (§4.6); evaluation (§4.7, Eq. 6) | Fig. 2 GNN, Fig. 3 map, Tables II–III |
| IV. Implementation and results | Implementation and app; register statistics; forecast skill; stuck thermometer; data efficiency; live and seasonal; discussion | Tables IV–VII, Figs. 4–5 |
| V. Conclusion | Summary of results, the limits, future work | — |

**Future work** (already in the draft, plus the new data):
- OCR trained on our transcripts.
- Register v2: 2017–2022 as a second, later test period.
- Blending the GNN with climatology for Tmin.
- Closer stations; hold out a NOAA station as a synthetic data-poor target to test transfer to another site.
- The automatic weather station planned for phase 2 (`docs/phase-2-weather-station-plan.md`).

**Figures and tables** (one file each in `figures/` and `tables/`):

| Float | File | Shows |
|---|---|---|
| Fig. 1 | `f1_pipeline.tex` (TikZ) | Digitization → files → model → app |
| Fig. 2 | `f2_gnn.tex` (TikZ) | Encoder, 4 GATv2 blocks, multi-lead decoder |
| Fig. 3 | `f3_graph_map.tex` + `graph_map.png` | Map of the nodes and edges |
| Fig. 4 | `f4_rmse_lead.tex` + `rmse_lead.png` | RMSE by lead day 1–6 |
| Fig. 5 | `f5_data_efficiency.tex` + `data_efficiency.png` | RMSE against fraction of SJCET months |
| Table I | `t1_literature.tex` | Positioning against the literature |
| Table II | `t2_graph.tex` | Node groups |
| Table III | `t3_training.tex` | Training settings |
| Table IV | `t4_results.tex` | Main scores |
| Table V | `t5_ablation.tex` | Data fractions |
| Table VI | `t6_live_season.tex` | Live-like test and seasons |
| Table VII | `t7_significance.tex` | Paired differences |

**References** (`references.bib` keys): `hawkins2023`, `singh2026tsr`, `singh2025ocr`, `raja2025pixels`,
`bi2023pangu`, `lam2023graphcast`, `chen2023fuxi`, `nipen2026bris`, `pal2024transfer`, `prasad2020cascadetabnet`,
`smock2022pubtables`, `li2023trocr`, `smith2011isd`, `brody2022gatv2`, `chen2016xgboost`, `gelaro2017merra2`,
`fey2019pyg`. Worth adding if cited: NASA POWER itself, Diebold–Mariano (1995), Harvey et al. (1997) for the
small-sample correction, and Magnus/psychrometric formula sources.

---

## 9. Writing rules for this paper

- Report every score as a **mean ± sd over 3 seeds**, and say which day subset it is on (all, common or clean).
- Compare with persistence **only on the common subset**.
- Call a difference "significant" only when the bootstrap CI excludes 0.
- Keep the negative results in. They are part of the contribution.
- Write "08:30 reading", "whole-degree readings" and "four-hop subgraph" consistently. Use "1→3" and "1→2→3" for
  the strategies.
- Units: °C for temperature, mm for rain in the results (the register is in cm), and a 2.5 mm rainy-day threshold.
- Tables and text are typed by hand. When results change, update every place listed in `paper/README.md` and the
  results tables in the root `README.md`, `model/README.md` and `AGENTS.md`.
- Do not copy `Report/data/metrics.json` over with new metrics. The Phase 1 report's text matches that frozen copy.

---

## 10. Where to find more

| Topic | File |
|---|---|
| Project overview, app | [`../README.md`](../README.md), [`../AGENTS.md`](../AGENTS.md) |
| Architecture | [`../docs/architecture.md`](../docs/architecture.md) |
| File formats | [`../docs/data-contracts.md`](../docs/data-contracts.md) |
| How results were made | [`../docs/reproducibility.md`](../docs/reproducibility.md) |
| Model details and results | [`../model/README.md`](../model/README.md) |
| Digitization decisions and oddities | [`../digitization/NOTES.md`](../digitization/NOTES.md) |
| Register v2 and gap filling | [`../docs/sjcet-gaps.md`](../docs/sjcet-gaps.md) |
| Known limitations | [`../docs/known-issues.md`](../docs/known-issues.md) |
