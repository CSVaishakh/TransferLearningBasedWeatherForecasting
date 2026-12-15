#!/usr/bin/env bash
# Stage 3 with a cross-validated epoch count: cv.py picks it per strategy and
# fraction (outputs/cv_epochs.json); each final run trains exactly that long.
set -euo pipefail
cd "$(dirname "$0")"
SEEDS="${SEEDS:-0 1 2}"
FRACTIONS="${FRACTIONS:-0.1 0.25 0.5 1.0}"
uv run python -W ignore cv.py
ep() { uv run python -c "import json;print(json.load(open('outputs/cv_epochs.json'))['epochs']['$1'])"; }
for f in $FRACTIONS; do
  for s in $SEEDS; do
    for k in scratch s13 s123; do
      id="${k}_f${f}_s${s}"
      [ -f "outputs/runs/$id/result.json" ] && { echo "skip $id"; continue; }
      init=(); [ $k = s13 ] && init=(--init outputs/runs/s1/best.pt); [ $k = s123 ] && init=(--init outputs/runs/s12/best.pt)
      e=$(ep "${k}_f${f}")
      echo "=== $id ($e epochs, $(date +%H:%M))"
      uv run python -W ignore train.py --stage 3 --run-id "$id" --fraction "$f" --seed "$s" --epochs 25 --stop-at "$e" "${init[@]}"
    done
  done
done
echo "STAGE3 DONE $(date +%H:%M)"
