# Product

<!-- impeccable:product-schema 1 -->

> Inferred from the repository (AGENTS.md, frontend/README.md, the app's pages) on 2026-12-28. The owner chose
> not to be interviewed, so every line below is an inference unless marked confirmed. Correct anything wrong.

## Platform

web

## Users

- The project team presenting the work at reviews and demos, on a laptop or projector (inferred primary).
- Examiners, faculty and the project guide judging the research question (inferred).
- Anyone at SJCET curious about the forecast for Palai (inferred, secondary).

## Product Purpose

The demo app of a final-year B.Tech project at SJCET Palai (Dept. of AI & DS). It shows:
a 6-day forecast for SJCET from a graph neural network pretrained on regional data and fine-tuned on the
college's digitized handwritten weather register; replays of past forecasts against what the register recorded;
the digitized register itself (July 2010 – June 2022); and the experiment's results. Success: a viewer understands
the research question (does pretraining reduce how much local data a station needs?) and can see the evidence.

## Positioning

The only forecast built from SJCET's own handwritten register, and an honest scorecard of whether transfer
learning helps a single small station.

## Operating Context

Runs locally: FastAPI serves files from disk to a React + Vite app (`./start.sh`). Not deployed publicly.
Live forecasts come from NASA POWER reanalysis (about 3 days late); the register stops in June 2022.

## Capabilities and Constraints

- Pages: Forecast (live and replay modes, day cards, forecast chart, network map), History (coverage, daily
  readings, monthly and annual rainfall, annual means, CSV download), Results (lead time, live-like test,
  data-fraction ablation, metrics table, forecast vs observed, seasons), About, Review Tool (placeholder).
- Confirmed by the owner: dark theme wanted; layout may change; all components and features must stay.
- Missing is not zero, above all for rain. Suspect values are flagged, not hidden.

## Brand Commitments

- Name in use: "SJCET Weather" / St. Joseph's College of Engineering and Technology, Palai. No logo asset in the repo.
- Dark theme (confirmed by the owner, 2026-12-28).

## Evidence on Hand

Real data only: `model/outputs/metrics.json`, forecasts, the register CSV. Do not invent results.
Do not claim that the GNN beats XGBoost, that stage 2 helps with full data, or that the GNN beats persistence on day 1.

## Product Principles

1. Honest numbers over flattering ones: show baselines beside the model.
2. Gaps stay gaps: never draw missing readings as zero.
3. The register is the hero: the project exists because of a handwritten notebook.
