#!/usr/bin/env bash
# Forced command for a dedicated, unprivileged demo host with rootless Docker.
set -euo pipefail
cd /opt/netkit-demo
sha=${SSH_ORIGINAL_COMMAND:?}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
read -r NETKIT_DEMO_ORIGIN < origin
[[ "$NETKIT_DEMO_ORIGIN" =~ ^https://[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]]
export NETKIT_DEMO_ORIGIN
exec 9>"$HOME/.netkit-deploy.lock"
flock -w 120 9
compose=(docker compose -f compose.demo.yml)
previous="$("${compose[@]}" ps -q demo)"
if [[ -n "$previous" ]]; then
  previous="$(docker inspect --format '{{.Config.Image}}' "$previous")"
  [[ "$previous" =~ ^netkit-team-demo:[a-f0-9]{40}$ ]]
fi
docker load --quiet
docker image inspect "netkit-team-demo:$sha" >/dev/null
activate() {
  NETKIT_DEMO_RELEASE="$1" "${compose[@]}" up -d --no-build --pull never --wait --wait-timeout 60 || return 1
  curl -fsS --max-time 10 -H "Host: ${NETKIT_DEMO_ORIGIN#https://}" http://127.0.0.1:4191/health |
    jq -e --arg sha "$1" '.ready and .sandbox.release == $sha'
}
if ! activate "$sha"; then
  if [[ -n "$previous" ]]; then
    activate "${previous#*:}"
  else
    "${compose[@]}" down
  fi
  exit 1
fi
