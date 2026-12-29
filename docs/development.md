# Development guide

## Setup

You need Linux or WSL2, [uv](https://docs.astral.sh/uv/), Node.js 18+ (for the web app) and `latexmk` with TeX Live
(for the report and paper).

```bash
(cd digitization && uv sync)
(cd model && uv sync)
(cd frontend/api && uv sync)
(cd frontend/web && npm install)
```

Each Python part has its own `.venv` and `uv.lock` (Python 3.11 or 3.12). Always use `uv run` from inside the part.
Add a dependency with `uv add <package>` there, and commit `pyproject.toml` with `uv.lock`.
PyTorch is pinned to the CPU build.

## Conventions

- **Settings** that define the experiment go in `model/config.yaml`. Paths used by the API go in `frontend/api/paths.py`.
- **Docstrings:** every script starts with what it does, how to run it, and what it writes.
- **Units in names:** `tmax_c`, `rain_mm`, `rh_pct`.
- **Long jobs are resumable** and skip finished work. Downloads write to a `.part` file, then rename it.
- **Files between parts** follow [data-contracts.md](data-contracts.md).
- **Wording of results:** give the mean ± standard deviation over seeds, and say when persistence covers fewer days.
- **Git:** work on a branch and merge to `main`. Never commit data or outputs; the repository is public.

## Checking a change

There are no automated tests. Do the check that matches the change:

| Changed | Check |
|---|---|
| Transcripts, `assemble.py` | `check_transcripts.py`, then `assemble.py`: still 40 page mismatches and 112/143 matching months, unless you corrected one |
| `build_dataset.py` | Prints 1,069 nodes, 8,884 edges and SJCET's observed days per variable. It overwrites `processed/`, so keep a copy |
| `wx.py`, `predict.py` | `uv run python predict.py 2015-07-10` equals `outputs/forecasts/2015-07-10.json` |
| `train.py` | One short run under a throwaway ID starting with `_` (`export.py` ignores those): `train.py --stage 3 --run-id _try --epochs 1 --init outputs/runs/s12/best.pt` |
| `analysis.py`, `export.py` | Rerun, and compare `metrics.json` with a copy from before |
| Shell scripts | `bash -n script.sh`; finished runs should print `skip` |
| API | Start it, open http://localhost:8000/docs, call the changed route |
| Web app | `npm run build && npm run lint`, then look at the page at desktop and phone widths |
| Report or paper | `latexmk -pdf`, and look for undefined references |

## Common tasks

**Correct a transcribed value.** Edit `digitization/work/transcripts_v2/mYYYYMM.csv`, note the reason in `remarks`, then run
`check_transcripts.py` and `assemble.py`. The app shows it at once; the model needs a rebuild and retraining.

**Transcribe more pages.** See [digitization/README.md](../digitization/README.md#adding-more-pages). Using the
2017–2022 register in the model also means deciding which years are training and test data before training.

**Show another model in replay mode.** Add it to `MODEL_LABELS` in `frontend/api/paths.py`, then run
`uv run python predict.py --export --run <run-id>`. Add it to `RUNS` in `Results.tsx` for the scatter plot.

**Add a baseline.** Produce one `[days, 5]` array per lead day in `baselines.py` and call `add(...)`. Add it to `BASE`
(and `PAIRS` for significance tests) in `analysis.py`.

**Add an API route.** Put it in `frontend/api/routes/`, its paths in `paths.py`, the type and call in `api.ts`, and
a row in the [endpoint table](../frontend/README.md#api-endpoints).

**Use another target station.** Set `local.node_id` in `config.yaml` to a GSOD ID in the graph. Runs scored at a
different station are left out by `export.py`.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `dataset.npz` not found | `processed/` is not in git: copy it, or run `build_dataset.py` |
| Process killed, exit code 137 | Out of memory. Do not run `live.py`, `predict.py` or the app's refresh while training |
| `size mismatch` when loading a checkpoint | `config.yaml` or `wx.py` no longer matches how the run was trained |
| Forecasts far off after a rebuild | `norm.json` was regenerated: restore the one that belongs to the checkpoints |
| `skip s123_...` but you wanted a rerun | Move `outputs/runs/<run>/` away first |
| A model is missing in replay mode | No `index.json` for it: run `predict.py --export --run <run-id>` |
| Live forecast shows an old date | Click **Refresh with latest data** or run `./start.sh --refresh` |
| Live forecast fails | No internet, or NASA POWER is down; the last one is kept |
| Port 8000 or 5173 in use | `start.sh` reuses a running server. Stop the old one to pick up code changes |
| `history` is empty | `data/sjcet/sjcet_daily_v2.csv` is missing: run `assemble.py` |
