#!/bin/bash
# Logs any appearance/disappearance of subfolders under vault/outputs/muse_drafts/,
# with a timestamp, so a future folder deletion (like the approved/ one) can be
# pinned to a moment in time instead of discovered after the fact with no evidence.
# Start:  bash tools/muse_folder_monitor.sh
# Stop:   Ctrl+C
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WATCH="$PROJECT_DIR/vault/outputs/muse_drafts"
LOG="$WATCH/_folder_monitor.log"

snapshot() { find "$WATCH" -maxdepth 1 -mindepth 1 -type d | sort; }

echo "Monitoring $WATCH for folder appear/disappear (Ctrl+C to stop). Log: $LOG"
last="$(snapshot)"
while true; do
  sleep 10
  current="$(snapshot)"
  if [ "$current" != "$last" ]; then
    ts="$(date '+%Y-%m-%d %H:%M:%S')"
    gone="$(comm -23 <(echo "$last") <(echo "$current"))"
    new="$(comm -13 <(echo "$last") <(echo "$current"))"
    {
      [ -n "$gone" ] && echo "$ts DISAPPEARED: $gone"
      [ -n "$new" ] && echo "$ts APPEARED: $new"
    } | tee -a "$LOG"
    last="$current"
  fi
done
