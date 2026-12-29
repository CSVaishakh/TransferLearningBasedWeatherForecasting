# AGENTS.md: context for AI agents (and new contributors)

Read this first. It says what the project is, how the parts connect, and what is easy to break.
Details live in the documents linked from each section.

## What this is

A final-year B.Tech project at SJCET Palai, Kerala (Department of AI & DS). It has two halves:

1. **Digitize** the college's handwritten weather register (July 2010 – June 2022 so far).
2. **Forecast** weather at SJCET 6 days ahead with a graph neural network trained in stages:
   regional reanalysis (1) → NOAA stations (2) → the small SJCET record (3).

**Research question:** does pretraining on data-rich regional sources reduce how much local data a
station needs? The deliverables are the experiment, a report, an IEEE paper and a demo web app.
This is research code run on one laptop, not a production service.

## Map

| Path | What | Docs |
|---|---|---|
| `digitization/` | Transcripts → `data/sjcet/sjcet_daily_v2.csv`; OCR experiments (not in use) | [README](digitization/README.md), [NOTES](digitization/NOTES.md) |
| `model/` | Downloads, graph, GNN training, baselines, analysis, forecasts | [README](model/README.md) |
| `frontend/api/` | FastAPI; serves files from disk | [README](frontend/README.md) |
| `frontend/web/` | React + Vite + TypeScript app | [README](frontend/README.md) |
| `Report/` | Phase 1 report (LaTeX), a frozen snapshot of older results | [README](Report/README.md) |
| `paper/` | IEEE paper (LaTeX), current results | [README](paper/README.md) |
| `docs/` | Architecture, file formats, reproducibility, development, known issues | [index](docs/README.md) |
| `start.sh` | Starts API (8000) and web app (5173) | [root README](README.md#starting-the-app) |

`model/data/` holds **scripts**; the data itself is in `model/raw/`, `model/processed/` and the root `data/`.

**Not in git** (a fresh clone lacks them): `data/`, `Dataset/`, `About/`, `model/raw/`,
`model/processed/`, `model/processed_v2/`, `model/outputs/`, `model/outputs_h1/`, `model/outputs_v2/`, `model/processed_live/`, `model/outputs_live/`, `digitization/work/`, `digitization/eval/`,
and any `*.csv`, `*.npz`, `*.pt`. If something looks missing, check this list before assuming a bug.

## Data flow

```
scans + photos ─(typed by hand)→ digitization/work/transcripts_v2/mYYYYMM.csv
   └ assemble.py → data/sjcet/sjcet_daily_v2.csv ┐
NASA POWER ─ download_power.py → model/raw/power ─┼ build_dataset.py → model/processed/{dataset.npz,nodes.csv,graph.pt}
NOAA GSOD ── download_gsod.py  → model/raw/gsod ──┘        │
                         train.py (s1 → s12 → stage-3 runs), baselines.py → model/outputs/
                         analysis.py → export.py → metrics.json;  predict.py, live.py → forecasts/*.json
                                                           └ frontend/api → frontend/web
```

The parts share **files, not imports**. Formats: [docs/data-contracts.md](docs/data-contracts.md).

## Commands

Each Python part is its own [uv](https://docs.astral.sh/uv/) project; run from inside it. There is no root environment.

```bash
./start.sh                                            # run the app
cd digitization && uv run python check_transcripts.py # validate transcripts (seconds)
cd digitization && uv run python assemble.py          # rebuild sjcet_daily_v2.csv (seconds)
cd model && uv run python predict.py 2015-07-10       # one forecast; good smoke test (< 2 min)
cd model && ./run_stage3.sh                           # after stages 1–2: ablation to export (hours)
cd model && ./run_all.sh                              # everything (many hours)
cd model && uv run python refresh.py --status         # automatic update: data, live model, last comparisons
cd frontend/web && npm run build && npm run lint      # type-check, build, lint
```

There is **no automated test suite and no CI**. How to check each kind of change:
[docs/development.md](docs/development.md#checking-a-change).

## Facts to know before editing

- **Node set:** 1,069 nodes = 1,062 reanalysis + 6 GSOD + 1 SJCET; 8,884 directed edges. SJCET is the last node.
- **Window:** 7 input days (`K` in `wx.py`) → 6 lead days (`horizon` in `config.yaml`).
- **Splits:** train 1990–2013, validation 2014, test 2015–2016, the same in every stage.
- **Target order** in every prediction array: `tmax, tmin, rain, tmean, td`; the rain logit is separate. RH is derived.
- **Run IDs:** `<strategy>_f<fraction>_s<seed>`, strategies `scratch`, `s13`, `s123`. Default: `s123_f1.0_s0`.
- **Register time shift:** the CSV keeps values on the *written* date. `build_dataset.load_sjcet` moves
  rain and Tmax to the previous day. Never shift the CSV as well.
- **Missing is not zero**, above all for rain. A blank means "not recorded".
- **`suspect` rows:** a rain-total mismatch removes only the rain value; doubt about a reading also removes temperatures.

## Results, and how to state them

Test 2015–2016, day 1, all SJCET training months, mean of 3 seeds (RMSE in °C, Tmax / Tmin):

| 1→3 | 1→2→3 | scratch | XGBoost | climatology | persistence (359 of 483 days) |
|---|---|---|---|---|---|
| 1.45 / 1.15 | 1.49 / 1.16 | 2.18 / 2.01 | 1.47 / 1.04 | 1.92 / 1.24 | 1.12 / 0.90 |

- Supported: pretraining beats training from scratch, significantly; it helps most for Tmax with little local data.
- **Not** supported: that the GNN beats XGBoost, that stage 2 helps with full data, or that the GNN beats
  persistence on day 1. Do not write these in the app, report or paper.
- Read numbers from `model/outputs/metrics.json` and `analysis.json`, not from memory or the Phase 1 report,
  which has older single-seed scores.

## Do not

- **Do not delete or regenerate `digitization/work/transcripts_v2/` or `work/transcripts/`.** They are hand-typed,
  exist only outside git and cannot be rebuilt by any script.
- **Do not delete `model/processed/norm.json`** while keeping checkpoints: they depend on its normalisation.
- **Do not retrain `s1`/`s12` casually.** Stage 3 starts from them, and `run_all.sh` does not reproduce them
  exactly ([why](docs/reproducibility.md#how-the-current-checkpoints-were-made)).
- **Do not pick models or settings on the 2015–2016 test years.** Stage-3 length comes from `cv.py`.
- **Do not run `live.py`, `predict.py` or the app's refresh during training** on the 7.6 GB laptop: it runs out of memory.
- **Do not mix the live model with the results.** `refresh.py` retrains on 2017 onwards, in `outputs_live/`. Its scores
  are not comparable with the published ones. It must never train on config `live.held_out` or the check months.
- **Do not overwrite `Report/data/metrics.json`** with current metrics: the report's text matches the frozen copy.
- **Do not commit datasets or outputs.** The GitHub repository is public.

## Change one, change the other

| If you change | Also update |
|---|---|
| Default run ID | `DEFAULT_RUN` in `model/wx.py`, `DEFAULT_MODEL` in `frontend/api/paths.py`, `useState` in `Results.tsx` |
| A model's display name | `STRATEGIES` in `model/export.py`, `MODEL_LABELS` in `paths.py`, `STRATEGY_COLOURS` and `RUNS` in `Results.tsx`, `SERIES` in both chart scripts |
| A JSON or CSV format | [docs/data-contracts.md](docs/data-contracts.md), `frontend/web/src/api.ts`, the API route |
| `TARGETS`, `K` or `horizon` | Checkpoints need retraining; `TARGETS` in `frontend/api/routes/results.py` |
| Results | Tables in the root README, `model/README.md`, this file and `paper/` |

## State of the project

Done: register for July 2010 – June 2022, 3-stage model, 3-seed ablation with significance tests, app, Phase 1 report, paper draft.
Open: the published models still use the 2010–2016 register (2017–2022 is used only in the `outputs_v2/` experiments),
OCR is unusable zero-shot (about 33–35% exact), and the Review Tool page is a placeholder. Full list: [docs/known-issues.md](docs/known-issues.md).
