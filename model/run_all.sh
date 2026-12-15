#!/usr/bin/env bash
# Full experiment: build data, baselines, stage 1, stage 2, then the stage-3
# data-efficiency ablation (3 strategies x 4 fractions x seeds, fine-tuning length
# chosen by cross-validation), then export.
#   ./run_all.sh            (resumable: finished runs are skipped)
#   SEEDS="0" ./run_all.sh  (quicker)
set -euo pipefail
cd "$(dirname "$0")"
SEEDS="${SEEDS:-0 1 2}"
FRACTIONS="${FRACTIONS:-0.1 0.25 0.5 1.0}"
run() {  # run <run-id> <args...>; skip if result exists
  local id=$1; shift
  if [ -f "outputs/runs/$id/result.json" ]; then echo "skip $id"; return; fi
  echo "=== $id ($(date +%H:%M))"
  uv run python -W ignore train.py --run-id "$id" "$@"
}

[ -f processed/dataset.npz ] || uv run python data/build_dataset.py
[ -f outputs/baselines.json ] || uv run python -W ignore baselines.py --seeds $SEEDS

run s1 --stage 1
run s12 --stage 2 --init outputs/runs/s1/best.pt

# stage 3: epoch count by leave-one-year-out CV (cv.py), then fixed-length runs
SEEDS="$SEEDS" FRACTIONS="$FRACTIONS" ./run_stage3_cv.sh
uv run python -W ignore analysis.py   # seeds, skill scores, significance -> outputs/analysis.json
uv run python -W ignore export.py
uv run python -W ignore predict.py --export
echo "ALL DONE $(date +%H:%M)"
