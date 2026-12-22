#!/usr/bin/env bash
# Runs the Playwright suite (`bun run test:e2e`, arguments passed on). Where Linux allows it, the run
# gets a network of its own with only loopback: when the machine's network changes (WSL mirrored
# networking does so every few seconds) Chromium drops requests in flight, even to localhost, and
# tests fail at random. Elsewhere, such as on macOS, the suite runs on the normal network.
set -euo pipefail

if unshare -rn ip link set lo up 2>/dev/null; then
  exec unshare -rn sh -c 'ip link set lo up && exec "$@"' sh bunx playwright test "$@"
fi
echo "e2e: no isolated network here; using the machine's own" >&2
exec bunx playwright test "$@"
