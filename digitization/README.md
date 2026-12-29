# Digitization: paper register → `sjcet_daily_v2.csv`

Turns the scanned and photographed SJCET weather register into one checked CSV with a row per day. The July 2010 –
June 2022 pages were **typed by hand**; the OCR tools here are experiments and not part of the pipeline.

Decisions, oddities in the register and coverage per year are in [NOTES.md](NOTES.md).
File formats are in [docs/data-contracts.md](../docs/data-contracts.md).

## Use

```bash
cd digitization
uv sync
uv run python check_transcripts.py          # check every page; add page IDs (m05 m11) for some only
uv run python assemble.py                   # write ../data/sjcet/sjcet_daily_v2.csv (add --xlsx for a workbook)
uv run python fill_gaps.py                  # optional: the gap-filled copy
```

Version 2 (July 2010 – June 2022, the file everything reads) and its gap filling: [docs/sjcet-gaps.md](../docs/sjcet-gaps.md).

`check_transcripts.py` checks that every day of the month is present, values are in range, wet ≤ dry, min < max, and
rain adds up to the total written on the page. `assemble.py` compares rain with `monthly_totals.csv` first and
uses the page's total only where that has none, so the two report different mismatch counts (40 pages and 30 months).

## Files

| File | Purpose |
|---|---|
| `check_transcripts.py` | Checks each transcript; also provides the reader used by `assemble.py` |
| `assemble.py` | Converts units, calculates RH, sets quality flags, writes the CSV |
| `fill_gaps.py` | Fills gaps in the v2 file from NASA POWER, flagged per value ([docs](../docs/sjcet-gaps.md)) |
| `NOTES.md` | Method, decisions and findings |
| `value_crops.py`, `grid_cells.py` | Experiment: crop handwritten values or table cells from a page |
| `clean_cell.py`, `ocr_test.py` | Experiment: clean crops and score zero-shot TrOCR on them |
| `glosat/` | Experiment: CPU-only Docker image of the GloSAT table detector |

Not in git:

| Path | Contents |
|---|---|
| `work/transcripts/mNN.csv` | **The first hand transcripts, 2010–2016 (v1). No script can recreate them; keep a backup** |
| `work/transcripts_v2/mYYYYMM.csv` | **Hand transcripts of 2010-07 – 2022-06 (v2; 2010–2016 read a second time). Also irreplaceable** |
| `work/monthly_totals.csv` | Written monthly totals, read by hand |
| `work/scan/`, `work/sum/` | Page images of the register and the summary pages |
| `work/pages.csv`, `work/qc_report.csv` | Written by `assemble.py` |
| `eval/` | 150 labelled cells and the OCR scores |

## Adding more pages

1. Render or photograph the page and rotate it upright.
2. Create `work/transcripts_v2/mYYYYMM.csv` in the
   [transcript format](../docs/data-contracts.md#2-digitizationworktranscriptsmnncsv-the-hand-transcripts).
   Type values exactly as written, with rain in cm. Leave unread cells empty and put doubts in `remarks`.
3. Add the month's written total to `work/monthly_totals.csv`.
4. For dates after June 2022, pass a later `--end` to `assemble.py` (default 2022-06-30); later rows are dropped.
5. Run both scripts and look at the new page's mismatches.

Words in `remarks` have an effect: "doubtful", "overwritten", "accumulated" and similar mark the row `suspect`
(see `DOUBT` and `ACCUM` in `assemble.py`).

## OCR experiments

`ocr_test.py` needs `eval/sample_cells/`. The best zero-shot result was 35% of cells read exactly.

`glosat/` needs Docker and a clone of `glosat_table_dataset`, with its models, next to this repository; set
`GLOSAT_REPO` if it is elsewhere.

```bash
cd glosat && ./build.sh && ./run.sh <image-folder> <output-folder>
```
