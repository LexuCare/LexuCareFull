#!/usr/bin/env bash
# LexuCare MCP contract test runner (live Supabase).
# Usage:
#   ./scripts/test-mcp.sh
#   LEXUCARE_MCP_SKIP_BOOKING=1 ./scripts/test-mcp.sh   # read-only
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -f supabase/.env.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source supabase/.env.local
  set +a
fi

export LEXUCARE_MCP_URL="${LEXUCARE_MCP_URL:-https://hbduhqauvowolfaeuwjc.supabase.co/functions/v1/mcp}"

if [[ -z "${LEXUCARE_MCP_URL:-}" ]]; then
  echo "Set LEXUCARE_MCP_URL to your Supabase MCP endpoint." >&2
  exit 1
fi

echo "MCP URL: $LEXUCARE_MCP_URL"
if [[ -z "${LEXUCARE_MCP_API_KEY:-}" ]]; then
  echo "Note: LEXUCARE_MCP_API_KEY not set — booking golden-path test will skip."
fi

npm run test:mcp
