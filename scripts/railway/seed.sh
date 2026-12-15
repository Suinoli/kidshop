#!/usr/bin/env bash
# Import products.csv + customers.csv into the deployed API.
# Demo shops/employees are seeded automatically on boot (SEED_DEMO=true).
#
# Usage:
#   scripts/railway/seed.sh              # import into shop s1
#   SHOP_ID=s2 scripts/railway/seed.sh   # import into another shop
#   DRY_RUN=1 scripts/railway/seed.sh    # validate only
source "$(dirname "$0")/lib.sh"

SHOP_ID="${SHOP_ID:-s1}"
echo "API: ${API_BASE_URL}"
echo "Waiting for ${API_URL}/health …"
healthy=false
for _ in $(seq 1 30); do
  if curl -fsS --max-time 5 "${API_URL}/health" >/dev/null 2>&1; then
    healthy=true
    break
  fi
  sleep 2
done
if ! $healthy; then
  echo "API is not healthy at ${API_URL}/health — check logs with: npm run railway:logs" >&2
  exit 1
fi

dry_run_flag=""
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  dry_run_flag="&dry_run=true"
fi

import_file() {
  local kind="$1" file="$2"
  if [[ ! -f "$file" ]]; then
    echo "Missing ${file}; skipping ${kind}." >&2
    return 0
  fi
  echo "→ importing ${kind} from ${file}…"
  curl -fsS -X POST \
    -F "file=@${file}" \
    "${API_BASE_URL}/imports/${kind}?shop_id=${SHOP_ID}${dry_run_flag}" \
    | python3 -m json.tool
  echo
}

import_file products "$REPO_ROOT/products.csv"
import_file customers "$REPO_ROOT/customers.csv"
echo "✓ import complete."
