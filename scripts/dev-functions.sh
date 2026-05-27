#!/usr/bin/env bash
# Boot every LexuCare edge function locally, pointed at the REMOTE Supabase
# DB (so we don't need Docker / local Postgres). The locally-served functions
# read secrets from supabase/.env.local.
#
# Usage:
#   ./scripts/dev-functions.sh
#
# Required:
#   - Supabase CLI installed (`brew install supabase/tap/supabase`)
#   - supabase/.env.local populated (copy from supabase/.env.local.example)

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -f "supabase/.env.local" ]; then
  echo "✗ supabase/.env.local not found"
  echo "  cp supabase/.env.local.example supabase/.env.local"
  echo "  then fill in the secrets from the Supabase dashboard."
  exit 1
fi

# --no-verify-jwt → allow unauthenticated calls (matches public endpoints).
# Without an explicit function name, `functions serve` mounts ALL functions.
exec supabase functions serve \
  --env-file supabase/.env.local \
  --no-verify-jwt
