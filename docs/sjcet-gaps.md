# SJCET register v2 (July 2010 – June 2022) and its gaps

The register now runs to June 2022. For v2 every page was transcribed again: 2010–2016 from the scans, read a second
time without the v1 transcripts, and 2017–2022 from the phone photos. `data/sjcet/sjcet_daily_v2.csv` is now the
only register CSV: the old `sjcet_daily.csv` (v1, 2010–2016) was removed, and the model, the API and the report charts
read v2. The current checkpoints and `metrics.json` were made from v1, so they change only after a rebuild and retraining.
v1 can be rebuilt with `uv run python assemble.py --dir work/transcripts --name "" --end 2016-12-31`.

| File (not in git) | What |
|---|---|
| `digitization/work/transcripts_v2/mYYYYMM.csv` | Hand transcripts of 2010-07 – 2022-06, one per month (143 files) |
| `data/sjcet/sjcet_daily_v2.csv` | Observed values, one row per day, 2010-07-01 – 2022-06-30, same columns as v1 |
| `data/sjcet/sjcet_daily_v2.xlsx` | Optional (`assemble.py --xlsx`). The same, plus sheets `monthly`, `gaps`, `pages`, `filled` and `fill_method` |
| `data/sjcet/sjcet_daily_v2_filled.csv` | Gaps filled from NASA POWER. Every value is flagged with its source |

```bash
cd digitization
uv run python check_transcripts.py --dir work/transcripts_v2
uv run python assemble.py         # defaults: --dir work/transcripts_v2 --name v2 --end 2022-06-30; add --xlsx for the workbook
uv run python fill_gaps.py        # after assemble: writes the filled CSV (and two sheets, if the xlsx exists)
```

No `--fallback` is needed: `transcripts_v2/` covers every month.

## The second reading of 2010–2016

The 78 months of 2010–2016 were read again from `work/scan/m-NN.png` and then compared with the v1 transcripts cell by
cell (dry, wet, min, max, rain). Before reconciling, the two readings agreed on 99.5% of the cells. The temperature
disagreements, and the rain disagreements in months whose total did not match, were looked at a third time on the scan
and the value on the page was kept, whichever reading had it (16 cells went back to v1's value). Afterwards the readings
agree on 99.7%. Of the 32 cells that still differ, 17 are rain digits, mostly ones where v2's reading makes the month match its
written total, or digits that cannot be decided; v2 notes the undecided ones in `remarks`.

What changed against v1:
- **August 2010:** v1 had shifted the 30th by one column and missed 24.5 cm of rain. v2 matches the written total.
- **Rain digits 3/8 and 0/6:** in Sep 2011, Jul 2012, Aug 2012 and Jul 2013 v1 read a 3 as an 8 (or a 0 as a 6), each
  worth 5 cm. With v2's reading the months match, or come closer to, their written totals.
- **Rain dashes:** v1 stored a dash on a day with readings as 0. v2 leaves it empty, as not recorded.
- **Temperatures:** 15 cells still differ from v1, nearly all checked on the scan (for example 17 Jan 2012 dry 26, not 20).

The differences per cell are listed in `digitization/work/v1_v2_cell_diffs.csv` (not in git).

## What is in the pages

- **February 2018** has no daily page, only a rainfall summary, so the whole month is a gap.
- **Covid-19 closures** (the `gaps` sheet, kind `covid closure`):
  - **7 March – 13 September 2020.** Instead of daily readings there are single visits: 18 May; 2 and 10 June;
    8, 17, 27 and 30 July; 3, 4, 6, 10, 13 and 20 August; 14–17 September. Each visit's rain reading holds all the
    rain since the previous visit. The 18 May reading is 52.70 cm for 73 days. Daily readings start again in
    October 2020, with Saturdays off.
  - **20 – 26 January 2021.**
  - **28 April – 30 June 2021.** The April page stops at the 27th. There are single readings on 28 May (20.00 cm)
    and 30 June (38.00 cm).
  - **15 January – 6 February 2022.**
- **Floods and rain holidays:** 2018-08 and 2019-08 (46.30 cm in one reading), 2021-10 (gauge overflow), 2021-11.
- **The gauge overflows.** October 2021 adds "above 25.00" to its total (79.88 + 25.00 = 104.88 cm), and August 2021
  carries a similar note. A heavy multi-day reading is therefore a lower bound.
- **Rain totals.** 100 of 143 months add up to the written total and 40 do not. Three have no written total: November
  and December 2012 are blank pages, and February 2019 has none.
  Mismatched months keep the values as written and are flagged `suspect`, as in v1.

Days with any reading: about 250 per year in 2011–2019, 117 in 2020, 184 in 2021 and 108 in the first half of 2022.

## How the gaps are handled

There are four rules, in order of importance:

1. **Missing stays missing in the observed file.** `sjcet_daily_v2.csv` never holds an estimate. A blank is not a
   zero, above all for rain.
2. **A multi-day rain reading is not a daily value.** The gauge is emptied only when it is read. A reading after
   unread days holds the rain of the whole span. `build_dataset.load_sjcet` already drops such readings. The filled
   file keeps each one, as written, in `rain_gauge_total_mm`.
3. **Estimates go in a separate file, flagged per value.** `sjcet_daily_v2_filled.csv` has `tmax_src`, `tmin_src`
   and `rain_src`. Their values are `observed`, `observed_suspect`, `imputed_power`, `disaggregated (N-day gauge
   total)` and `power_scaled (gap of N days)`. `gap_kind` says why the day was not read.
4. **Never score a forecast on a filled value.** Filled values may be used as training input, if at all, and only
   with the flag kept.

### Temperature: regression on NASA POWER at the SJCET grid cell

`register = a + b × POWER + one offset per calendar month`, fitted by least squares on `qc_flag = ok` days. The
2015–2016 test years are left out of the fit. Both series must be on the register's clock: the register's Tmax on
date D is the maximum of D−1, so it is paired with POWER Tmax of D−1. Tmin stays on D.

For Tmax, the register after 2016 reads about 1.2 °C warmer than in 2010–2014, relative to POWER. A new thermometer
or a moved screen would both explain this. So each Tmax estimate also gets the mean error of observed days within
90 days. The scores below were fitted on 2010–2014 and measured on the 699 qc-ok days of 2017–2022, in °C:

| Method | Tmax RMSE | Tmax bias | Tmin RMSE | Tmin bias |
|---|---|---|---|---|
| Raw POWER | 4.67 | −4.07 | 1.47 | −0.53 |
| Monthly climatology | 2.11 | −1.26 | 1.34 | −0.08 |
| Regression on POWER | 1.99 | −1.22 | **1.15** | 0.07 |
| Regression + 90-day local offset, with a 30-day gap simulated around each scored day | **1.63** | −0.04 | — | — |

Raw POWER is far too cool for Tmax at Palai, so it cannot be used directly.

### Rain: share out what the gauge caught

- **Gaps up to 14 days** (weekends, holidays, short closures). The reading that ends the gap is shared across the
  span in proportion to POWER daily rain. The gauge total is kept exactly. If POWER has no rain in the span, the
  reading is split evenly.
- **Longer gaps** (the 2020 and 2021 closures). Weeks of evaporation and the overflow make the gauge total
  unreliable. These days get POWER rain × the register/POWER ratio for the calendar month. The ratio is worked out
  from one-day readings only and ranges from 1.2 (January) to 4.6 (March): POWER badly underestimates Palai's rain.
  For comparison:

  | Span | Filled sum | Gauge reading |
  |---|---|---|
  | 7 Mar – 18 May 2020 | 740 mm | 527 mm |
  | 29 May – 30 Jun 2021 | 439 mm | 380 mm |
  | 28 Apr – 28 May 2021 | 1,550 mm | 200 mm |

  The 2020 gauge reading being lower fits evaporation over 73 days. The 2021 one fits an overflowing gauge: Cyclone
  Tauktae brought very heavy rain to Kerala in mid-May 2021. Daily rain in these spans is the weakest part of the
  filled file.

### Other options considered

- **Multivariate imputation from neighbours** (the GSOD stations, nearby POWER cells): more
  inputs, but the stations have gaps of their own. The SJCET cell alone already gets Tmin to 1.15 °C.
- **Using the model itself to fill** (stage-1/2 GNN): this would leak the model into its own training data.
- **Dropping the closure months**: this is what the model does now. It wastes nothing as long as the splits end in
  2016.

## Using v2 in the model

`load_sjcet` reads v2, but `model/processed/`, which the published models use, was built from v1 and has not been
rebuilt. `model/processed_v2/` holds a dataset built from v2, for the
[improvement experiments](../model/README.md#improvement-experiments-register-v2) only. The splits (train 1990–2013, validation 2014, test 2015–2016) are the same in every stage, and the
checkpoints depend on them. Those experiments use January 2021 – June 2022 as a second, later test period.
Moving the published results to v2 is a decision for the team, not a fix.

## Still open

- Written totals for 2017–2022 come from the daily pages. They have not been checked against the rainfall-summary
  photos.
