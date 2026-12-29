#!/usr/bin/env bash
# Improvement experiments on register v2 (processed_v2 -> outputs_v2), all from the stage-1
# checkpoint (1->3, the best published strategy) with all local training months:
#   base   the published setup, on the v2 register
#   gate   + persistence-gated output (train.py --gate)
#   frz    + fine-tune only feed-forward layers, norms and decoder (--freeze 4)
#   ext    + local training months 2017-2020 (--extra-local)
# and every combination. Each arm's epoch count comes from leave-one-year-out CV over
# 2011-2014 (cv.py); then 3 seeds. Test: 2015-2016 (as published) and test2 2021-01..2022-06
# (never trained on). Then baselines, stacking (stack.py, weights fitted on 2014 only) and
# the report (improve_report.py -> outputs_v2/improve.json).
#   ./improve.sh        (resumable)
# Do not run predict.py, live.py or the app's refresh while this runs (memory).
set -euo pipefail
cd "$(dirname "$0")"
export WX_PROC=processed_v2 WX_OUTS=outputs_v2
SEEDS="${SEEDS:-0 1 2}"
EXTRA=2017-01-01:2020-12-31
[ -f processed_v2/dataset.npz ] || { mkdir -p processed_v2; cp processed/norm.json processed_v2/; uv run python data/build_dataset.py; }

declare -A ARMS=(
  [base_]=""
  [gate_]="--gate"
  [frz_]="--freeze 4"
  [ext_]="--extra-local $EXTRA"
  [gate_frz_]="--gate --freeze 4"
  [gate_ext_]="--gate --extra-local $EXTRA"
  [frz_ext_]="--freeze 4 --extra-local $EXTRA"
  [gate_frz_ext_]="--gate --freeze 4 --extra-local $EXTRA"
)
for tag in base_ gate_ frz_ ext_ gate_frz_ gate_ext_ frz_ext_ gate_frz_ext_; do
  args="${ARMS[$tag]}"
  echo "##### arm $tag ($args) $(date +%H:%M)"
  uv run python -W ignore cv.py --tag "$tag" --strategies s13 --fractions 1.0 --train-args="$args"
  e=$(uv run python -c "import json;print(json.load(open('outputs_v2/cv_epochs.json'))['epochs']['${tag}s13_f1.0'])")
  for s in $SEEDS; do
    id="${tag}s13_f1.0_s${s}"
    [ -f "outputs_v2/runs/$id/result.json" ] && { echo "skip $id"; continue; }
    echo "=== $id ($e epochs)"
    uv run python -W ignore train.py --stage 3 --run-id "$id" --seed "$s" --epochs 25 --stop-at "$e" \
      --init outputs/runs/s1/best.pt $args
  done
done
[ -f outputs_v2/baselines.json ] || uv run python -W ignore baselines.py --fractions 1.0 --seeds $SEEDS --extra-local $EXTRA
[ -f stack.py ] && uv run python -W ignore stack.py
[ -f improve_report.py ] && uv run python -W ignore improve_report.py
echo "IMPROVE DONE $(date +%H:%M)"
