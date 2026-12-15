#!/usr/bin/env bash
# Show recent Railway logs for a service.
#
# Usage:
#   scripts/railway/logs.sh                 # API runtime logs (150 lines)
#   scripts/railway/logs.sh pos             # POS runtime logs
#   scripts/railway/logs.sh api --build     # API build logs
#   scripts/railway/logs.sh storefront 300  # custom line count
source "$(dirname "$0")/lib.sh"
ensure_link

target="${1:-api}"
lines=150
build_flag=()

shift || true
for arg in "$@"; do
  case "$arg" in
    --build) build_flag=(--build) ;;
    *[!0-9]*) echo "Ignoring unknown argument: $arg" >&2 ;;
    *) lines="$arg" ;;
  esac
done

svc="$(resolve_service "$target")"
if [[ "$svc" == "all" ]]; then
  echo "Specify a single service: api | pos | storefront" >&2
  exit 1
fi

railway logs --service "$svc" "${build_flag[@]}" --lines "$lines"
