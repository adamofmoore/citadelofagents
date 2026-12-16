#!/usr/bin/env bash
set -euo pipefail

PORT="${CITADEL_PORT:-${1:-4242}}"
export CITADEL_HOST="127.0.0.1"
export CITADEL_PORT="$PORT"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 22.5) is required to run Citadel of Agents." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "Opening portal to Citadel of Agents on http://127.0.0.1:${PORT} ..."
exec node "${SCRIPT_DIR}/server.mjs"
