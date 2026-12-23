#!/usr/bin/env bash
# Full experiment: build data, stage 1, stage 2, then everything in run_stage3.sh
# (baselines, stage-3 ablation, analysis, export, replay forecasts).
#   ./run_all.sh            (resumable: finished runs are skipped)
#   SEEDS="0" ./run_all.sh  (quicker)
set -euo pipefail
cd "$(dirname "$0")"
run() {  # run <run-id> <args...>; skip if result exists
  local id=$1; shift
  if [ -f "outputs/runs/$id/result.json" ]; then echo "skip $id"; return; fi
  echo "=== $id ($(date +%H:%M))"
  uv run python -W ignore train.py --run-id "$id" "$@"
}

[ -f processed/dataset.npz ] || uv run python data/build_dataset.py

run s1 --stage 1
run s12 --stage 2 --init outputs/runs/s1/best.pt

./run_stage3.sh  # reads SEEDS and FRACTIONS from the environment
