#!/usr/bin/env bash
# Fails if a released migration was edited or removed (frozen-migrations.sha256), or if
# schema.ts has changes with no matching migration. drizzle-kit only
# writes files when the schema differs from the latest snapshot, so any
# unstaged or untracked file in the migrations folder afterwards is drift.
# Staged files count as accepted, so this passes right before committing them.
set -eu
cd "$(dirname "$0")/.."
dir=src/server/db/drivers/sqlite/migrations

# Released migrations are frozen: users' databases already ran them. A new migration adds its own
# line to frozen-migrations.sha256 in the PR that adds it; existing lines never change.
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
if ! (cd "$(dirname "$dir")" && sha256 -c frozen-migrations.sha256 >/dev/null 2>&1); then
  echo "A released migration in $dir was edited or removed. Add a new migration instead (see frozen-migrations.sha256)." >&2
  exit 1
fi

bunx drizzle-kit generate
pending=$(git diff --name-only -- "$dir"; git ls-files --others --exclude-standard -- "$dir")
if [ -n "$pending" ]; then
  echo "Migrations in $dir don't match schema.ts. Review these, then stage and commit them:" >&2
  echo "$pending" >&2
  exit 1
fi
