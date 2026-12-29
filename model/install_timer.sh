#!/usr/bin/env bash
# Run refresh.py every day with a systemd user timer.
#   ./install_timer.sh            install and start (daily at 13:00; WX_AT=07:30 ./install_timer.sh for another time)
#   ./install_timer.sh --remove   stop and remove
# If the laptop was off at that time, it runs once soon after the next start.
# See what it does:  journalctl --user -u sjcet-refresh -e      uv run python refresh.py --status
set -euo pipefail
cd "$(dirname "$0")"
DIR="$HOME/.config/systemd/user"
if [ "${1:-}" = "--remove" ]; then
  systemctl --user disable --now sjcet-refresh.timer || true
  rm -f "$DIR"/sjcet-refresh.{service,timer}
  systemctl --user daemon-reload
  echo "removed"; exit 0
fi
[ -x .venv/bin/python ] || { echo "run 'uv sync' in model/ first"; exit 1; }
mkdir -p "$DIR"
cat > "$DIR/sjcet-refresh.service" <<EOF
[Unit]
Description=SJCET weather: newest data, forecast, monthly retraining

[Service]
Type=oneshot
WorkingDirectory=$PWD
ExecStart="$PWD/.venv/bin/python" -W ignore refresh.py
# Stay out of the way: low priority, and the first to go if memory runs out (it resumes next time)
Nice=15
IOSchedulingClass=idle
OOMScoreAdjust=500
TimeoutStartSec=6h
EOF
cat > "$DIR/sjcet-refresh.timer" <<EOF
[Unit]
Description=Daily SJCET weather update

[Timer]
OnCalendar=*-*-* ${WX_AT:-13:00}:00
Persistent=true
RandomizedDelaySec=5m

[Install]
WantedBy=timers.target
EOF
systemctl --user daemon-reload
systemctl --user enable --now sjcet-refresh.timer
systemctl --user list-timers sjcet-refresh.timer --no-pager
