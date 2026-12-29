# IEEE paper

**Historical Weather Data Digitization and Staged Transfer Learning for Data-Efficient Local Weather Forecasting**

A draft conference paper in `IEEEtran` format. The built version is [paper.pdf](paper.pdf). It has the current,
cross-validated three-seed results; the [Phase 1 report](../Report/README.md) has older ones.

Writing guide with all project details, results and what may be claimed: [PAPER_GUIDE.md](PAPER_GUIDE.md).

## Build

```bash
cd paper
latexmk -pdf paper.tex
```

## Layout

| Path | Contents |
|---|---|
| `paper.tex` | Preamble, authors, abstract, order of sections and floats |
| `sections/` | The five sections: introduction, literature survey, methodology, results, conclusion |
| `tables/t1–t7*.tex` | One table per file |
| `figures/f1–f5*.tex` | One figure per file; f1 and f2 are drawn in TikZ, f3–f5 include a PNG |
| `references.bib` | References |
| `scripts/make_figures.py` | Draws `rmse_lead.png` and `data_efficiency.png` |

## Where the numbers come from

Tables and text are **typed by hand**, so check them whenever results change.

| Item | Source |
|---|---|
| Scores, skill, significance (t4, t7) | `model/outputs/analysis.json` |
| Data fractions (t5) | `model/outputs/ablation.csv` |
| Live and seasonal (t6) | `model/outputs/metrics.json` |
| Stage-3 epochs | `model/outputs/cv_epochs.json` |
| Early-stopping comparison | `model/outputs/runs_es/` |
| Register statistics | `digitization/assemble.py` output |

Redraw the two charts (needs `model/outputs/`):

```bash
cd model && uv run python ../paper/scripts/make_figures.py
```

`graph_map.png` is not drawn by this script; `model/export.py` writes a similar map to `model/outputs/figures/`.
