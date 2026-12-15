#!/usr/bin/env bash
# Idempotently provision / reconcile the ShopKid Railway production stack:
#   Postgres + API (Dockerfile) + POS (static) + Storefront (static)
#
# Usage:
#   scripts/railway/provision.sh
#
# Override targets with env vars (see scripts/railway/lib.sh):
#   RAILWAY_PROJECT_ID=... RAILWAY_REPO=owner/repo RAILWAY_BRANCH=main
source "$(dirname "$0")/lib.sh"
require_railway

if ! railway whoami --json >/dev/null 2>&1; then
  echo "Not logged in to Railway. Run: railway login" >&2
  exit 1
fi
ensure_link

service_exists() {
  railway service list --json 2>/dev/null | python3 -c '
import json, sys
name = sys.argv[1]
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(1)
sys.exit(0 if any(s.get("name") == name for s in data) else 1)
' "$1"
}

ensure_service() {
  local name="$1"
  if service_exists "$name"; then
    echo "✓ service '${name}' exists"
  else
    echo "→ creating service '${name}' from ${RAILWAY_REPO}@${RAILWAY_BRANCH}…"
    railway add --service "$name" --repo "$RAILWAY_REPO" --branch "$RAILWAY_BRANCH" --json >/dev/null
  fi
}

ensure_database() {
  if service_exists "$DB_SERVICE"; then
    echo "✓ database '${DB_SERVICE}' exists"
  else
    echo "→ creating Postgres database…"
    local out
    out="$(railway add --database postgres --json)"
    DB_SERVICE="$(printf '%s' "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("serviceName", "Postgres"))')"
    export DB_SERVICE
    echo "✓ created database '${DB_SERVICE}'"
  fi
}

domain_for() {
  local svc="$1"
  local domain
  domain="$(railway domain list --service "$svc" --json 2>/dev/null | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
for d in data.get("domains") or []:
    name = d.get("domain")
    if name:
        print(name if name.startswith("http") else "https://" + name)
        break
')"
  if [[ -z "$domain" ]]; then
    domain="$(railway domain --service "$svc" --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["domain"])')"
  fi
  printf '%s' "$domain"
}

set_var() {
  local svc="$1" key="$2" value="$3"
  railway variable set "${key}=${value}" --service "$svc" --skip-deploys --json >/dev/null
}

ensure_service "$API_SERVICE"
ensure_service "$POS_SERVICE"
ensure_service "$STOREFRONT_SERVICE"
ensure_database

API_URL="$(domain_for "$API_SERVICE")"
POS_URL="$(domain_for "$POS_SERVICE")"
STOREFRONT_URL="$(domain_for "$STOREFRONT_SERVICE")"
API_BASE_URL="${API_URL}/api/v1"
export API_URL POS_URL STOREFRONT_URL API_BASE_URL

echo "→ configuring API service (Dockerfile in apps/api)…"
railway environment edit \
  --service-config "$API_SERVICE" source.rootDirectory "/apps/api" \
  --service-config "$API_SERVICE" build.builder DOCKERFILE \
  --service-config "$API_SERVICE" build.dockerfilePath "Dockerfile" \
  --service-config "$API_SERVICE" deploy.startCommand "uvicorn app.main:app --host 0.0.0.0 --port 8080" \
  --service-config "$API_SERVICE" deploy.healthcheckPath "/health" \
  --service-config "$API_SERVICE" source.checkSuites true \
  --service-config "$API_SERVICE" build.watchPatterns '["apps/api/**"]' \
  --json >/dev/null

set_var "$API_SERVICE" PORT "8080"
set_var "$API_SERVICE" DATABASE_URL '${{'"${DB_SERVICE}"'.DATABASE_URL}}'
set_var "$API_SERVICE" AUTO_CREATE_TABLES "true"
set_var "$API_SERVICE" SEED_DEMO "true"
set_var "$API_SERVICE" CORS_ORIGINS "${POS_URL},${STOREFRONT_URL}"
# JWT_SECRET is generated once; preserve an existing value if present.
if ! railway variable list --service "$API_SERVICE" --json 2>/dev/null | python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d.get("JWT_SECRET") else 1)'; then
  set_var "$API_SERVICE" JWT_SECRET "$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
fi

configure_static() {
  local svc="$1" app="$2"
  echo "→ configuring ${svc} service (Nx build: ${app})…"
  railway environment edit \
    --service-config "$svc" source.branch "$RAILWAY_BRANCH" \
    --service-config "$svc" build.builder RAILPACK \
    --service-config "$svc" build.buildCommand "npx nx build ${app} --configuration=production" \
    --service-config "$svc" deploy.startCommand "node scripts/railway/static-server.mjs dist/apps/${app}" \
    --service-config "$svc" deploy.healthcheckPath "/healthz" \
    --service-config "$svc" source.checkSuites true \
    --service-config "$svc" build.watchPatterns "[\"apps/${app}/**\",\"libs/shared/**\",\"package.json\",\"package-lock.json\",\"nx.json\",\"tsconfig.base.json\",\"scripts/railway/**\"]" \
    --json >/dev/null

  set_var "$svc" VITE_API_URL "$API_BASE_URL"
  set_var "$svc" NX_DAEMON "false"
  set_var "$svc" RAILPACK_NODE_VERSION "20"
  set_var "$svc" RAILPACK_NODE_NPM_INSTALL "npm ci --include=dev"
}

configure_static "$POS_SERVICE" "pos"
configure_static "$STOREFRONT_SERVICE" "storefront"

cat <<EOF

✓ Railway stack is configured.

  API:        ${API_URL}/health          (${API_BASE_URL})
  POS:        ${POS_URL}
  Storefront: ${STOREFRONT_URL}
  Database:   ${DB_SERVICE}

Next steps:
  1. Push/merge to ${RAILWAY_REPO}@${RAILWAY_BRANCH} — Railway auto-deploys.
  2. Watch status:  npm run railway:status
  3. Import data:   npm run railway:seed
EOF
