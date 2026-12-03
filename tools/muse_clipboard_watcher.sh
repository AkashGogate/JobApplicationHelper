#!/bin/bash
# Watches the clipboard for Muse drafts and drops them into incoming/ for review.
# Only acts when the clipboard's first line is the marker below -- everything else
# you copy (passwords, code, normal work) is ignored entirely, never read into a
# file or shown to anything. Ask Muse to put the marker at the top of its draft,
# or add it yourself, then copy as usual.
# Start:  bash tools/muse_clipboard_watcher.sh
# Stop:   Ctrl+C
set -euo pipefail

MARKER="#muse-draft"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INCOMING="$PROJECT_DIR/vault/outputs/muse_drafts/incoming"
mkdir -p "$INCOMING"

echo "Watching clipboard for '$MARKER' drafts (Ctrl+C to stop)..."
last=""
while true; do
  current="$(pbpaste 2>/dev/null || true)"
  if [ "$current" != "$last" ]; then
    last="$current"
    first_line="$(printf '%s' "$current" | head -n1)"
    if [ "$first_line" = "$MARKER" ]; then
      body="$(printf '%s' "$current" | tail -n +2)"
      out="$INCOMING/clip_$(date +%Y%m%d_%H%M%S).md"
      printf '%s\n' "$body" > "$out"
      echo "Captured draft -> $(basename "$out")"
    fi
  fi
  sleep 3
done
