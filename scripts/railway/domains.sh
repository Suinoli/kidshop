#!/usr/bin/env bash
# Show custom domains and the exact DNS records required by Railway.
# Usage: scripts/railway/domains.sh
source "$(dirname "$0")/lib.sh"
ensure_link

for svc in "$API_SERVICE" "$POS_SERVICE" "$STOREFRONT_SERVICE"; do
  echo "== ${svc} =="
  railway domain list --service "$svc" --json 2>/dev/null | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    data = {}
for d in data.get("domains") or []:
    print("  " + str(d.get("domain")) + "  type=" + str(d.get("type")) + "  status=" + str(d.get("syncStatus")))
'
  echo
done

echo "Railway custom-domain DNS requirements (CNAME + TXT are both required):"
echo "  Example: railway domain status <domain> --service <service> --json"
