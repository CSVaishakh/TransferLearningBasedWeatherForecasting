#!/usr/bin/env bash
# Everything after stages 1-2, reusing their checkpoints (outputs/runs/s1, s12):
# baselines, the data-efficiency ablation (3 strategies x 4 fractions x seeds,
# fine-tuning length chosen by cross-validation), analysis, export, replay forecasts.
#   ./run_stage3.sh            (resumable: finished runs are skipped)
#   SEEDS="0" ./run_stage3.sh  (quicker)
set -euo pipefail
cd "$(dirname "$0")"
export SEEDS="${SEEDS:-0 1 2}"
export FRACTIONS="${FRACTIONS:-0.1 0.25 0.5 1.0}"

for f in outputs/runs/s1/best.pt outputs/runs/s12/best.pt; do
  [ -f "$f" ] || { echo "missing $f: run ./run_all.sh first"; exit 1; }
done
[ -f outputs/baselines.json ] || uv run python -W ignore baselines.py --seeds $SEEDS

./run_stage3_cv.sh                    # epoch count by leave-one-year-out CV, then fixed-length runs
uv run python -W ignore analysis.py   # seeds, skill scores, significance -> outputs/analysis.json
uv run python -W ignore export.py
for r in s123_f1.0_s0 s13_f1.0_s0 scratch_f1.0_s0; do  # the models the app offers in replay mode
  if [ -f "outputs/runs/$r/best.pt" ]; then uv run python -W ignore predict.py --export --run "$r"; fi
done
echo "ALL DONE $(date +%H:%M)"
