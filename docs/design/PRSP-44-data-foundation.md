# Data foundation: migrations and full CRUD API

**Status:** Implemented
**Epic:** PRSP-44

## Goal

Finish roadmap stage 1 ([product.md → Roadmap](../product.md#roadmap)) so that the MVP's **CRUD** pillar
works end to end for Shafts, Veins and Nuggets, deletes can be undone, and every later epic (links,
search, Ingots) can add tables to databases people already have.

Today ([architecture.md → API](../architecture.md#api)):

- Tables are created with hand-written `CREATE TABLE IF NOT EXISTS` in `sqlite/client.ts`. Nothing can
  alter an existing table, and databases created before the foreign keys were added don't have them.
- The API has read and create routes only. Shaft and Vein `update`/`delete` throw "not implemented",
  Nugget `update` returns `undefined` for a missing id and doesn't bump `updatedAt`, and an unknown parent
  id on create returns 500.

## Design

### Migrations

Per D1 (**drizzle-kit**):

- `schema.ts` stays the single source of the schema. `drizzle-kit generate` writes SQL migrations to
  `src/server/db/drivers/sqlite/migrations/` (committed). drizzle-kit is a new **dev** dependency.
- `client.ts` drops the hand-written DDL and runs Drizzle's `migrate()` on startup, after
  `PRAGMA foreign_keys = ON`. Tests (`DB_PATH=:memory:`) and the e2e server run the same migrations,
  so they exercise the real schema.
- **Baseline:** the first migration is generated from the current `schema.ts`.
- **Adopting existing databases:** a database with tables but no migration journal predates migrations.
  On startup it's upgraded once: rebuild each table with the baseline DDL and copy the rows across (the
  standard SQLite table-rebuild, inside a transaction, with foreign keys off for the copy and
  `PRAGMA foreign_key_check` before commit), then record the baseline as applied. This adds the missing
  foreign keys without losing data. Orphaned rows found by the check abort the upgrade with a clear error
  rather than being dropped silently.
  *Changed in PRSP-49:* with no release yet, the migrations were squashed into one baseline (including
  the soft-delete columns) and this adoption step was removed; pre-release databases are recreated
  instead. Step 4's separate soft-delete migration is folded into that baseline.
- A `bun run db:generate` script wraps `drizzle-kit generate`. A check in CI fails if `schema.ts` has
  changes with no matching migration (`drizzle-kit check` or generate-and-diff).

### Soft delete and Trash

Per D2 (**soft delete, 30-day retention**). The UI (undo toast, Trash view) belongs to the
workspace-shell epic; this epic delivers the data model and API it needs.

**Columns.** Every node table gets two nullable columns, added by the first migration after the baseline:

| Column | Meaning |
| --- | --- |
| `deletedAt` | ISO timestamp of the delete, `NULL` while live. |
| `deletionRootId` | Id of the record the user deleted. Equal to the row's own `id` for that record; its descendants, deleted with it, carry the root's id. |

**Delete** (`repo.delete(id)`) runs in one transaction: set `deletedAt = now` and `deletionRootId = id` on the
record, and the same values on its live descendants (Shaft → its Veins → their Nuggets; Vein → its
Nuggets). Descendants already in the Trash from an earlier delete keep their own root, so each delete can
be undone on its own. Returns `false` if the id doesn't exist or is already deleted.

**Reads hide deleted rows.** Every repository read and every parent check filters `deletedAt IS NULL`
through one helper per table (`live(table)`), not hand-written conditions, so a new query can't forget it.
A trashed record behaves as missing everywhere outside the Trash: `GET` returns 404, `PATCH` returns 404, and
creating or moving a record under a trashed parent fails like an unknown parent (400). Later epics (links,
search, Ingots) must use the same helper; their design docs should say how they show a reference to a
trashed Nugget.

**Restore** (`repo.restore(rootId)`) clears both columns on every row with that `deletionRootId`, in one
transaction. It fails with `ParentInTrashError` if the root's parent is itself in the Trash (for example: a
Nugget was deleted, then its Vein); the client restores the parent first.

**Trash listing** returns deletion roots only (rows where `id = deletionRootId`), newest first, each with
`id`, `kind`, `title`, `deletedAt`, the ids and titles of its ancestors (for "was in *Shaft › Vein*"), and how
many descendants were deleted with it.

**Purge.** Rows whose `deletedAt` is older than the retention period are hard-deleted; the foreign keys'
`ON DELETE CASCADE` removes descendants with them. A sweep runs at startup and then every 24 hours while
the server runs. It's idempotent, so several replicas sweeping at once is harmless (principle 3). Retention
comes from `TRASH_RETENTION_DAYS` (default `30`). Purging one root early ("Delete permanently") uses the
same hard delete.

### Repository contract

`StorageRepository` keeps its shape; the gaps are filled in and a trash repository is added:

| Method | Behaviour |
| --- | --- |
| `update(id, input)` (all three) | Partial update. Sets `updatedAt` to now. Returns the updated record, or `null` if the id doesn't exist or is in the Trash. An empty input still bumps `updatedAt` (a touch). |
| `delete(id)` (all three) | Soft delete as above. `true` if deleted, `false` if missing or already deleted. |
| `create`, `update` with a parent id | An unknown or trashed `shaftId`/`veinId` throws `ParentNotFoundError` (new, `src/server/db/errors.ts`) instead of leaking the SQLite constraint error. |
| `trash.list()` | Deletion roots, as above. |
| `trash.restore(id)` | Restores a deletion root and everything deleted with it. Returns the restored root, `null` if `id` isn't a deletion root, throws `ParentInTrashError` if its parent is trashed. |
| `trash.purge(id)` | Hard-deletes one deletion root and its descendants. `true`/`false`. |
| `trash.purgeExpired(before)` | Hard-deletes every row deleted before `before`. Returns the count. |

**Moving records is allowed.** `VeinUpdateInputSchema` accepts `shaftId` and `NuggetUpdateInputSchema`
accepts `veinId`, so a Vein can move to another Shaft and a Nugget to another Vein. The same parent check
applies.

New schema: `ShaftUpdateInputSchema` (partial `title`), exported beside the others;
`ShaftUpdateInput` becomes `Static<typeof ShaftUpdateInputSchema>`. `deletedAt` and `deletionRootId` stay
out of the domain types and input schemas: live records never carry them, and the Trash listing has its
own `TrashEntry` type.

`getByVeinId` returns `{ id, title }[]` ([PRSP-24](https://github.com/Spudd1e/prospector/issues/24)).

The deprecated memory driver (`drivers/memory/`) is deleted: it's commented out, untested, and would
otherwise need every contract change mirrored (closes that item in [PRSP-48](https://github.com/Spudd1e/prospector/issues/48)).

### API

New routes, all under `/api`, all with request/response schemas so OpenAPI and Eden pick them up:

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| GET | `/shafts/:id` | 200 Shaft | 404 |
| PATCH | `/shafts/:id` | 200 Shaft | 404, 422 (validation) |
| DELETE | `/shafts/:id` | 204 | 404 |
| PATCH | `/veins/:id` | 200 Vein | 404, 400 (unknown `shaftId`), 422 |
| DELETE | `/veins/:id` | 204 | 404 |
| PATCH | `/nuggets/:id` | 200 Nugget | 404, 400 (unknown `veinId`), 422 |
| DELETE | `/nuggets/:id` | 204 | 404 |
| GET | `/trash` | 200 `TrashEntry[]` | |
| POST | `/trash/:id/restore` | 200 restored record | 404 (not a deletion root), 409 (parent in Trash) |
| DELETE | `/trash/:id` | 204 (purged) | 404 |

The undo toast calls `POST /trash/:id/restore` with the id it just deleted, so `DELETE` needs no body.

Changed: `POST /veins` and `POST /nuggets` with an unknown parent return **400** `{ error }` instead of 500.

**Errors in one place.** An `onError` hook on the `/api` group maps domain errors to responses:
`ParentNotFoundError` → 400, `ParentInTrashError` → 409, and any unhandled error → 500
`{ error: "Internal Server Error" }` (no stack or SQL in the body; logged server-side). Routes keep returning
404 themselves when a repository returns `null`/`false`. Every error body stays `{ error: string }`. The hook
lives in a plugin shared by `routes/index.ts` and `test/helpers.ts`, so route tests exercise it.

**Trailing slashes ([PRSP-25](https://github.com/Spudd1e/prospector/issues/25)).** API paths answer the same with or without a trailing slash and never fall
through to the HTML catch-all.

### Client

Out of scope. Eden types the new routes automatically. Service wrappers and the edit, delete, undo-toast and
Trash UI arrive with the workspace-shell epic. Only `Home.tsx` changes, for the `title` field ([PRSP-24](https://github.com/Spudd1e/prospector/issues/24)).

### Testing

Per [AGENTS.md → Testing](../../AGENTS.md#testing):

- **Driver tests:** update, move, soft delete with descendants, reads hiding trashed rows, restore
  (including a nested earlier delete keeping its own root, and `ParentInTrashError`), purge and
  `purgeExpired` with a fixed `before`.
- **Route tests:** every status in the API table.
- **Migration test:** build a pre-migration database (old DDL, no foreign keys, some rows), run startup,
  and check the rows survive and the foreign keys now exist.
- No e2e: nothing here is user-visible until the UI epic.

## Decisions

### D1. How the database schema is migrated
- **Options:** (a) drizzle-kit migrations generated from `schema.ts`; (b) hand-written numbered SQL files with
  a runner and `schema_version` table; (c) keep `CREATE TABLE IF NOT EXISTS` and recreate databases on change.
- **Chosen:** (a). `schema.ts` is the single source of the schema, migrations are versioned and reviewable, and
  it fits the Drizzle stack. The current schema becomes the baseline; databases created before migrations are
  upgraded in place (see Migrations).
- **Why:** (b) lets `schema.ts` and the SQL drift apart; (c) loses user data on upgrade. The cost of (a) is a
  new dev dependency and a baseline migration. A schema change without a migration fails CI.

### D2. What deleting a record does
- **Options:** (a) hard delete with cascade; (b) soft delete with a nullable `deletedAt`; (c) hard delete plus a
  tombstone table.
- **Chosen:** (b), with a Trash and 30-day retention, so a delete can be undone (undo toast, Trash view).
- **Why:** (a) and (c) allow no undo. The price of (b): every read must exclude trashed rows (one `live(table)`
  helper per table), restoring a record whose parent is trashed fails with 409, and deleted data stays on
  disk until the retention sweep. Deletions are recorded only until purged, so this doesn't replace
  tombstones for a future sync. An Ingot with a trashed source Nugget shows a placeholder (PRSP-88, D3).

## Alternatives considered

- **Hard delete, or hard delete plus a tombstone table** (D2). Neither allows undo, which is wanted.
- **Undo by delaying the delete on the client.** Covers the toast but not a Trash view, and loses the
  delete if the tab closes.
- **Mark only the deleted record and hide descendants through their ancestors.** One row per delete, but
  every read would join up the tree to decide visibility. Marking descendants keeps reads to one column.
- **PUT (full replace) instead of PATCH.** The update schemas are already partial, and partial updates
  suit an autosaving editor.
- **422 or 404 for an unknown parent id.** 404 would be ambiguous with "the record in the path doesn't
  exist"; 422 is Elysia's schema-validation status. 400 says "your request references something that
  isn't there".
- **Checking the parent exists in the route** before writing. Two queries and a race; doing it in the
  driver keeps it in one transaction and keeps routes thin (principle 7).
- **Forbid moving records.** Simpler, but the schemas already allow it and moving notes between Veins is
  basic tree-sidebar behaviour.
- **Drop and recreate pre-migration databases.** Loses data; rejected in D1.

## Rollout

1. **Migration tooling and baseline** (D1): drizzle-kit, generated baseline, `migrate()` on startup,
   adoption of pre-migration databases, `db:generate` script, schema-drift check in CI. Must ship before any
   other schema change. Updates architecture.md (data model, build and run).
2. **Domain errors and the error hook:** `ParentNotFoundError`, the shared `onError` plugin; `POST` with an
   unknown parent returns 400.
3. **Update and move:** `update` in all three repositories (Nugget fix: `null`, `updatedAt`), moving Veins and
   Nuggets, `ShaftUpdateInputSchema`, `GET /shafts/:id` and the three `PATCH` routes. Deletes the memory driver.
4. **Soft delete:** migration adding `deletedAt` and `deletionRootId`, the `live()` read helper on every
   existing query, `delete` with descendants, the three `DELETE` routes.
5. **Trash:** `trash.list`, `restore`, `purge`, `purgeExpired`, the retention sweep and
   `TRASH_RETENTION_DAYS`, the `/trash` routes and `ParentInTrashError` → 409.
6. **Nugget summaries return `title`** ([PRSP-24](https://github.com/Spudd1e/prospector/issues/24)).
7. **Trailing-slash API paths** ([PRSP-25](https://github.com/Spudd1e/prospector/issues/25)).

Step 4 needs 1 (it's a migration) and 2 (parent checks); 5 needs 4. Steps 6 and 7 can ship any time. Each
step updates architecture.md for what it ships.
