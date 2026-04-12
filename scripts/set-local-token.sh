#!/usr/bin/env bash
# Helper: print and copy LOCAL_API_TOKEN from .env for local dev
# Usage: ./scripts/set-local-token.sh

set -euo pipefail
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE="$ROOT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo ".env not found in $ROOT_DIR. Create one from .env.local.example first." >&2
  exit 1
fi

TOKEN_LINE=$(grep '^LOCAL_API_TOKEN=' "$ENV_FILE" || true)
if [ -z "$TOKEN_LINE" ]; then
  echo "LOCAL_API_TOKEN not set in $ENV_FILE" >&2
  exit 1
fi

TOKEN=${TOKEN_LINE#LOCAL_API_TOKEN=}
TOKEN=$(echo -n "$TOKEN" | tr -d '\r\n')
if [ -z "$TOKEN" ]; then
  echo "LOCAL_API_TOKEN is empty in $ENV_FILE" >&2
  exit 1
fi

echo "LOCAL_API_TOKEN:" 
echo "$TOKEN"

# Copy to clipboard (macOS pbcopy)
if command -v pbcopy >/dev/null 2>&1; then
  echo -n "$TOKEN" | pbcopy
  echo "(copied to clipboard)"
else
  echo "(pbcopy not found; token not copied)"
fi

echo
echo "Browser injection snippet (paste in DevTools Console):"
echo
echo "localStorage.setItem('openclaw:local-api-token', '$TOKEN');"
echo "// then reload the UI page"

exit 0
