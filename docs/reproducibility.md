# Reproducibility

## What each result needs

| To do this | You need |
|---|---|
| Run the app | `data/sjcet/`, `model/outputs/` |
| Make a replay forecast | `model/processed/`, `model/outputs/runs/<run>/` |
| Make a live forecast | The same, plus internet |
| Rerun stage 3 and all scores | `model/processed/`, `model/outputs/runs/{s1,s12}/` |
| Rebuild everything | Internet and `digitization/work/{transcripts_v2/,monthly_totals.csv}` |

None of these are in git. The quickest way to set up a second machine is to copy `data/`, `model/processed/` and
`model/outputs/` from one that has them.

## Back up what cannot be rebuilt

| Path | Size | Why it is irreplaceable |
|---|---|---|
| `digitization/work/transcripts_v2/` | 580 KB | 143 months typed by hand (July 2010 – June 2022) |
| `digitization/work/transcripts/` | 320 KB | The first transcription, 79 pages (2010–2016); the published models use it |
| `digitization/work/monthly_totals.csv` | 4 KB | Read by hand from the summary pages |
| `digitization/eval/sample_cells/` | small | 150 hand-labelled OCR test cells |
| `About/` | | Original scans and phone photos. **Not present on every machine**: check where your copy is |
| `model/outputs/runs/{s1,s12}/`, `model/processed/norm.json` | | Every stage-3 result starts from these |

Everything else can be downloaded or recomputed.

## Rebuilding from scratch

```bash
# 1. Register
cd digitization && uv sync
uv run python check_transcripts.py
uv run python assemble.py                 # expect 112/143 months matching, 2,674 observed days

# 2. Regional data
cd ../model && uv sync
uv run python data/download_power.py      # ~1 h, resumable, ~850 MB
uv run python data/download_gsod.py       # NOAA answers slowly: allow about an hour; resumable, ~30 MB
uv run python data/build_dataset.py       # expect 1069 nodes, 8884 edges

# 3. Training, scores, forecasts
./run_all.sh                              # stages 1–2 take about 7 min per epoch on CPU
uv run python live.py
```

`download_gsod.py` was added after the fact: the original station files were copied by hand from a full GSOD archive
(`Dataset/`, 12 GB, 26 of the years 1940–2023 on the main laptop). No code reads `Dataset/`. The script selects the same 37 stations
with the same coverage figures. The existing files end on 2025-08-24, so a fresh download contains more of 2025.
That affects no train, validation or test day.

## How the current checkpoints were made

The published scores do **not** come from one uninterrupted `run_all.sh`:

| Run | How it was trained | What `run_all.sh` does now |
|---|---|---|
| `s1` | 4 epochs, **starting from the earlier next-day stage-1 checkpoint** (`outputs_h1/runs/s1`) | Up to 12 epochs from random weights |
| `s12` | 4 epochs from `s1` | Up to 10 epochs from `s1` |
| Stage 3 | Epoch count from `cv.py`, seeds 0–2 | The same |

To repeat the original stages 1–2:

```bash
uv run python train.py --stage 1 --run-id s1  --epochs 4 --init outputs_h1/runs/s1/best.pt
uv run python train.py --stage 2 --run-id s12 --epochs 4 --init outputs/runs/s1/best.pt
```

Every run stores its arguments in `outputs/runs/<run>/result.json` under `args`.

| Folder | Contents |
|---|---|
| `outputs/runs/` | Current runs |
| `outputs/runs_es/` | Stage-3 runs that stopped early on 2014; the paper's comparison. To repeat one, run `train.py --stage 3` without `--stop-at` and with another `--run-id` |
| `outputs/cv/` | Cross-validation folds (logs only) |
| `outputs_h1/` | Archived next-day (1-day horizon) experiment |

## Caches that do not refresh themselves

The scripts skip work whose output exists; they do not notice changed inputs. After a change, move the old output away:

| You changed | Redo |
|---|---|
| The register or raw data | `build_dataset.py`, then baselines, stage 3 and everything after it |
| `config.yaml` regions, variables or `graph.k` | The same, plus stages 1–2 and `norm.json` |
| `horizon` | Stages 1–3, baselines, and everything after |
| Stage-3 settings | `outputs/cv/`, `cv_epochs.json`, the stage-3 runs |
| Only `export.py` or `analysis.py` | Rerun `analysis.py`, then `export.py` |

`norm.json` deserves care: it is computed once and never updated. Keep it with the checkpoints trained on it, and
delete it only when retraining from stage 1. Move `outputs/runs/` aside rather than deleting it.
