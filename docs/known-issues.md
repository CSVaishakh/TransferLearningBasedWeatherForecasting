# Known issues and open work

Reviewed 2026-12-29.

## Risks

- **The transcripts have no copy in git.** `digitization/work/transcripts_v2/` and `transcripts/` are hand-made and
  ignored by `.gitignore`.
  Losing the laptop loses the digitization. See [what to back up](reproducibility.md#back-up-what-cannot-be-rebuilt).
- **No automated tests or CI.** Checks are manual ([list](development.md#checking-a-change)).

## Limits of the results

- **The GNN does not beat XGBoost** with all the data, or persistence on day 1.
- **The choice of cross-validation was made after seeing test scores.** The test years are not used in the selection
  itself. The paper says so; keep that statement.
- **The register is coarse.** Whole degrees, and a maximum thermometer that sticks: 19% of Tmax and 45% of Tmin test
  days are in runs of five or more equal readings. This flatters persistence.
- **Rain is weakly predictable** at a single gauge (62–63% rain/no-rain accuracy on day 1).
- **Humidity at SJCET is unreliable**, because the register has no true daily mean temperature.
- **Live forecasts are weaker than the headline scores.** With no recent SJCET readings (the register ends in June 2022), day-1 Tmax error for 1→3
  rises from 1.45 to 2.02 °C.

## Data

- **The published models use only 2010–2016.** The register now runs to June 2022, but `model/processed/` and the
  checkpoints were made from the first version ([details](sjcet-gaps.md#using-v2-in-the-model)).
- **30 of 143 months** do not match the written rain total (19 of 78 in the first version); their rain values are marked `suspect` and not used in training.
- **November and December 2012 and February 2018** have no daily entries, and the Covid-19 closures leave long gaps
  ([list](sjcet-gaps.md#what-is-in-the-pages)).
- **2017–2022 was read only once**, so its error rate is unknown. 2010–2016 was read twice, with 99.5% agreement.

## Code

- **Climatology-fill runs are incomplete and not comparable.** Only `s123c_f0.1_s0` finished, and it used early stopping
  on 2014. It still appears in the ablation in `metrics.json` and on the Results page.
- **`run_all.sh` does not reproduce `s1` and `s12` exactly** ([details](reproducibility.md#how-the-current-checkpoints-were-made)).
- **Model labels are repeated** in Python, the API and the web app and must match exactly
  ([list](../AGENTS.md#change-one-change-the-other)).
- **NOAA data changes source in August 2025.** GSOD ended, and its successor SSOD has slightly different daily
  values and no record for Coimbatore ([sources.py](../model/sources.py)). Only the live model uses it.
- **Two saturation-pressure formulas:** 17.67/243.5 in digitization and `build_dataset.py`, 17.62/243.12 in `wx.rh_from`.
  The difference is negligible, and unifying them would change published numbers.
- **The Review Tool** is a placeholder until something writes `cells.csv`.
- **Unused but kept:** `download_era5.py` with the `era5` block in `config.yaml`, and the OCR and GloSAT scripts.
- **The web bundle is one 890 KB file.** Fine locally; split it before hosting.

## Repository

- **Stale branches.** Four feature branches and five `backup-pre-rewrite-*` branches exist locally and on GitHub.
  All are fully contained in `main`.
- **The Phase 1 report has older numbers** than the README and paper. This is deliberate.
