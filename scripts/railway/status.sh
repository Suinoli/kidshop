#!/usr/bin/env bash
# Show ShopKid Railway services, latest deployments, domains, and health checks.
source "$(dirname "$0")/lib.sh"
ensure_link

echo "Project: ${RAILWAY_PROJECT_ID}  Environment: ${RAILWAY_ENVIRONMENT}  Branch: ${RAILWAY_BRANCH}"
echo

railway service list --json 2>/dev/null | python3 -c '
import json, sys
try:
    services = json.load(sys.stdin)
except Exception:
    services = []
for svc in services:
    latest = svc.get("latestDeployment") or {}
    source = svc.get("source") or {}
    name = svc.get("name")
    status = latest.get("status") or svc.get("status") or "?"
    repo = source.get("repo") or source.get("image") or ""
    print(f"- {name}: {status}  repo={repo}")
    if svc.get("url"):
        print("    url: " + svc["url"])
'

echo
echo "Domains:"
for svc in "$API_SERVICE" "$POS_SERVICE" "$STOREFRONT_SERVICE"; do
  domains=$(railway domain list --service "$svc" --json 2>/dev/null | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
for d in data.get("domains") or []:
    print(d.get("domain", ""))
')
  for domain in $domains; do
    echo "- ${svc}: https://${domain}"
  done
done

echo
echo "Health:"
for check in "${API_URL}/health" "${POS_URL}/healthz" "${STOREFRONT_URL}/healthz"; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 "$check" || true)
  echo "- ${check} → ${code:-unreachable}"
done
