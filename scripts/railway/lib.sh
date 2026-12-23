#!/usr/bin/env bash
# Shared configuration + helpers for the ShopKid Railway scripts.
# Override any value via environment variables.
set -euo pipefail

RAILWAY_PROJECT_ID="${RAILWAY_PROJECT_ID:-8cf279ac-fb91-440a-a229-b339ff5c4543}"
RAILWAY_ENVIRONMENT="${RAILWAY_ENVIRONMENT:-production}"
RAILWAY_REPO="${RAILWAY_REPO:-Suinoli/kidshop}"
RAILWAY_BRANCH="${RAILWAY_BRANCH:-main}"

API_SERVICE="${API_SERVICE:-shopkid-api}"
POS_SERVICE="${POS_SERVICE:-pos}"
STOREFRONT_SERVICE="${STOREFRONT_SERVICE:-storefront}"
DB_SERVICE="${DB_SERVICE:-Postgres}"

API_URL="${API_URL:-https://shopkid-api-production.up.railway.app}"
POS_URL="${POS_URL:-https://pos-production-638f52ac.up.railway.app}"
STOREFRONT_URL="${STOREFRONT_URL:-https://storefront-production-6e22c59b.up.railway.app}"
API_BASE_URL="${API_BASE_URL:-${API_URL}/api/v1}"

# Custom domains (kept in API CORS_ORIGINS alongside the Railway URLs).
POS_CUSTOM_URL="${POS_CUSTOM_URL:-https://app.fancyfawn.in}"
STOREFRONT_CUSTOM_URL="${STOREFRONT_CUSTOM_URL:-https://fancyfawn.in}"
STOREFRONT_WWW_URL="${STOREFRONT_WWW_URL:-https://www.fancyfawn.in}"
CORS_ORIGINS="${CORS_ORIGINS:-${POS_URL},${STOREFRONT_URL},${POS_CUSTOM_URL},${STOREFRONT_CUSTOM_URL},${STOREFRONT_WWW_URL}}"

export RAILWAY_PROJECT_ID RAILWAY_ENVIRONMENT RAILWAY_REPO RAILWAY_BRANCH
export API_SERVICE POS_SERVICE STOREFRONT_SERVICE DB_SERVICE
export API_URL POS_URL STOREFRONT_URL API_BASE_URL
export POS_CUSTOM_URL STOREFRONT_CUSTOM_URL STOREFRONT_WWW_URL CORS_ORIGINS

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export REPO_ROOT

require_railway() {
  if ! command -v railway >/dev/null 2>&1; then
    echo "railway CLI not found. Install: https://docs.railway.com/guides/cli" >&2
    exit 1
  fi
}

ensure_link() {
  require_railway
  railway link --project "$RAILWAY_PROJECT_ID" --environment "$RAILWAY_ENVIRONMENT" >/dev/null 2>&1 || true
}

resolve_service() {
  case "${1:-all}" in
    api) echo "$API_SERVICE" ;;
    pos) echo "$POS_SERVICE" ;;
    storefront) echo "$STOREFRONT_SERVICE" ;;
    db|postgres) echo "$DB_SERVICE" ;;
    all) echo "all" ;;
    *) echo "$1" ;;
  esac
}
