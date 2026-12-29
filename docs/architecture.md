# Architecture

## Overview

```mermaid
flowchart LR
  subgraph D[digitization/]
    T[work/transcripts_v2] --> A[assemble.py]
  end
  A --> S[(data/sjcet/sjcet_daily_v2.csv)]
  P[NASA POWER] --> RP[(model/raw/power)]
  G[NOAA GSOD] --> RG[(model/raw/gsod)]
  subgraph M[model/]
    B[build_dataset.py] --> PR[(processed/)]
    PR --> TR[train.py + cv.py]
    PR --> BL[baselines.py]
    TR --> AN[analysis.py + export.py]
    BL --> AN
    TR --> F[predict.py / live.py]
  end
  S --> B
  RP --> B
  RG --> B
  AN --> O[(model/outputs)]
  F --> O
  O --> API[frontend/api]
  S --> API
  API --> W[frontend/web]
```

Three parts, three separate environments. They communicate only through files whose formats are fixed in
[data-contracts.md](data-contracts.md). Any part can be rebuilt, or replaced, without importing another's code.
The one runtime link is `POST /api/forecast/live/refresh`, which runs `model/live.py` as a subprocess.

## Model code

Everything in `model/` builds on `wx.py`:

| Module | Depends on | Role |
|---|---|---|
| `wx.py` | `config.yaml`, `processed/` | `Data` (arrays, normalisation, batching), `WeatherGNN`, `load_weights`, `loss_fn`, `metrics` |
| `train.py` | `wx` | `stage_setup` (what is visible, what is weighted), training loop, evaluation |
| `cv.py` | runs `train.py` | Chooses the stage-3 epoch count |
| `baselines.py` | `wx`, `train` | Baselines on identical days and months |
| `analysis.py` | saved predictions only | Seeds, skill scores, significance |
| `export.py` | results on disk | `metrics.json`, figures |
| `predict.py`, `live.py` | `wx`, `train` | Replay and live forecasts |

`train.stage_setup` is the centre of the experiment. It returns a visibility mask (which observations a stage may
see) and loss weights per node. All three stages, the data fractions, cross-validation and the baselines' training
months come from this one function, which is what keeps the comparisons fair.

Scripts: `run_all.sh` → stages 1–2, then `run_stage3.sh` → baselines, `run_stage3_cv.sh`, analysis, export, replay.
`run_climfill.sh` is a separate side experiment. All skip runs that already have a result.

## Web app

- `paths.py` is the only place in the API that knows where files are. `SJCET_MODEL_OUT` points it at another output folder.
- The API has no database and no authentication, and binds to localhost. It is a local demo.
- In the web app, `api.ts` holds every type and fetch call, `pages/` has one file per route, and `useApi` gives
  each page the same loading, error and retry behaviour.

## Design decisions

| Decision | Reason |
|---|---|
| Parts share files, not code | They were built in parallel, and need very different dependencies |
| One graph and one set of weights in all stages | Transfer only means fine-tuning; nothing is re-mapped between stages |
| Missing values: zero plus a mask input | SJCET has gaps every weekend and holiday, so the model must know what is missing |
| All 6 lead days predicted at once | Avoids feeding forecasts back in and accumulating error |
| RH derived from mean temperature and dewpoint | Keeps the outputs physically consistent |
| Stage 3 trains on SJCET's 4-hop neighbourhood (92 of 1,069 nodes) | Four message-passing layers cannot see further, so results are identical and an epoch takes about 12 s instead of 400 s |
| NASA POWER instead of ERA5 | The Copernicus queue was too slow; POWER needs no key |
| 6-day horizon | POWER is about 3 days late, so "today plus two days" is lead day 4–6 |
| Epoch count by leave-one-year-out CV | 2014 alone is atypical and stopped training too early ([details](../model/README.md#choosing-the-stage-3-training-length)) |
| Hand transcription instead of OCR | Zero-shot TrOCR read about a third of cells correctly, and there was no GPU to fine-tune it |
