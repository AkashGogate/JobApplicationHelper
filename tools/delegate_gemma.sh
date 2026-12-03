#!/bin/bash
# Delegate an atomic coding task to local gemma3:4b via Ollama.
# Usage: bash tools/delegate_gemma.sh "write a Node.js function that reads a file..."
#
# Returns Gemma's raw response. Claude reviews and implements.
# Fallback: if Ollama not running, prints error and exits 1.

MODEL="${GEMMA_MODEL:-gemma3:4b}"
PROMPT="$1"

if [ -z "$PROMPT" ]; then
  echo "Usage: delegate_gemma.sh \"<atomic prompt>\"" >&2
  exit 1
fi

TMP=$(mktemp /tmp/delegate_gemma_XXXXXX.json)
python3 -c "import json,sys; print(json.dumps({'model': sys.argv[1], 'stream': False, 'prompt': sys.argv[2]}))" "$MODEL" "$PROMPT" > "$TMP"

RESPONSE=$(curl -sf http://localhost:11434/api/generate \
  -H "Content-Type: application/json" \
  -d @"$TMP" 2>/dev/null)

rm -f "$TMP"

if [ -z "$RESPONSE" ]; then
  echo "ERROR: Ollama not running or unreachable. Run: ollama serve" >&2
  exit 1
fi

python3 -c "import json,sys; r=json.loads(sys.stdin.read()); print(r.get('response','ERROR: no response field'))" <<< "$RESPONSE"
