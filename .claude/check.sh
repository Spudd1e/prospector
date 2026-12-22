#!/usr/bin/env bash
# Mirrors .github/workflows/ci.yml. Quiet on success (one line per step); prints the tail on failure.
set -u
cd "$(dirname "$0")/.." || exit 1
[ -d node_modules ] || bun install --frozen-lockfile >/dev/null 2>&1 || { echo "FAIL install"; exit 1; }
fail=0
step() {
  local name=$1; shift
  if out=$("$@" 2>&1); then echo "ok   $name"; else echo "FAIL $name"; printf '%s\n' "$out" | tail -n 40; fail=1; fi
}
step typecheck bun run typecheck
step migrations bun run db:check
step test bun test --pass-with-no-tests
step build bun run build
exit $fail
