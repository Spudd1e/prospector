#!/usr/bin/env bash
# Reads changed file names on stdin; prints "false" (skip e2e) only when every file is on the allowlist
# that e2e can't be affected by, else "true". An empty list prints "true".
# Keep in sync with docs/architecture.md (Testing), AGENTS.md and tools/needs-e2e.test.ts.
set -u
files=$(cat) || { echo true; exit 0; }
# grep -v exits 1 when no line is off the allowlist; exit 2 (an error) must not skip e2e.
rc=0
grep -qvE '^docs/|^tools/|\.md$|\.test\.ts$|^\.gitattributes$|^LICENSE$|^src/server/db/drivers/sqlite/frozen-migrations\.sha256$|^$' <<<"$files" || rc=$?
if [ -n "$files" ] && [ "$rc" -eq 1 ]; then
  echo false
else
  echo true
fi
