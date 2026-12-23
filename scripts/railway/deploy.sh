#!/usr/bin/env bash
# Redeploy ShopKid services on Railway from the latest main commit.
#
# Usage:
#   scripts/railway/deploy.sh                 # api + pos + storefront
#   scripts/railway/deploy.sh api             # only the API
#   scripts/railway/deploy.sh pos storefront  # multiple services
#   scripts/railway/deploy.sh --local api     # upload local tree instead of main
source "$(dirname "$0")/lib.sh"
ensure_link

local_upload=false
if [[ "${1:-}" == "--local" ]]; then
  local_upload=true
  shift
fi

if [[ $# -eq 0 ]]; then
  set -- all
fi

deploy_from_source() {
  local svc="$1"
  echo "→ redeploying ${svc} from ${RAILWAY_REPO}@${RAILWAY_BRANCH}…"
  railway redeploy --service "$svc" --from-source --yes
}

deploy_local() {
  local svc="$1"
  echo "→ uploading local code to ${svc}…"
  if [[ "$svc" == "$API_SERVICE" ]]; then
    railway up "$REPO_ROOT/apps/api" --path-as-root --service "$svc" --detach -m "manual local deploy"
  else
    railway up "$REPO_ROOT" --service "$svc" --detach -m "manual local deploy"
  fi
}

run_one() {
  local raw="$1"
  local svc
  svc="$(resolve_service "$raw")"
  if [[ "$svc" == "all" ]]; then
    for item in "$API_SERVICE" "$POS_SERVICE" "$STOREFRONT_SERVICE"; do
      if $local_upload; then deploy_local "$item"; else deploy_from_source "$item"; fi
    done
    return
  fi
  if $local_upload; then deploy_local "$svc"; else deploy_from_source "$svc"; fi
}

for target in "$@"; do
  run_one "$target"
done

echo "✓ deploy request(s) submitted. Check status with: npm run railway:status"
