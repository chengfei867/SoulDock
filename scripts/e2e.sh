#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/build.sh --test
if [[ "${1:-}" == "--live" ]]; then
  : "${SOULDOCK_TEST_BASE:?Set SOULDOCK_TEST_BASE to an API root}"
  if [ -t 0 ]; then
    read -rs -p 'API key (hidden): ' credential
    echo
    printf '%s\n' "$credential" | dist/SoulDockChecks.app/Contents/MacOS/SoulDock
    unset credential
  else
    dist/SoulDockChecks.app/Contents/MacOS/SoulDock
  fi
else
  node Tests/loopback.mjs
fi
