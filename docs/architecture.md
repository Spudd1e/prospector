# Prospector — Architecture

How Prospector is built **on `main`**: everything here should be checkable against the code. Plans
live elsewhere:

- what's coming and why: [product.md](product.md) (vision, scope, roadmap);
- why a larger feature is built the way it is: [design/](design/) (per-feature choices are in each doc's Decisions section);
- durable architecture decisions: [Decisions](#decisions) below.

A PR that changes something described here updates this doc in the same PR.

## Overview

Prospector is a **desktop app** built as a modular monolith on Bun. An Electrobun window loads the React
client, which calls a local REST API in the app's main process (see
[Desktop development build](#desktop-development-build)). For development and testing, one Bun process serves
both the API and the client to a browser:

- **Elysia** handles `/api/*`; `Bun.serve` serves the client bundle (`index.html`) for every other path.
- **SQLite** (through Drizzle) stores the data, behind a swappable `StorageRepository` interface.
- **React** calls the API through **Eden Treaty**, which types every request end-to-end from the server's
  route definitions, with no hand-written API client types.

The development setup:

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>react-router] --> Svc[services/*<br/>Eden Treaty client]
  end
  Svc -- "HTTP /api/*" --> Routes
  subgraph Bun process
    Routes[Elysia routes<br/>validation via t schemas] --> Repo[StorageRepository]
    Repo --> Driver[SqliteDriver<br/>Drizzle ORM]
    Static["GET /* → index.html"]
  end
  Driver --> DB[(SQLite file<br/>DB_PATH)]
  Browser -. "page load" .-> Static
```

## Design principles

Rules every change must follow. Where the current code falls short, the gap is tracked as an issue
(see [Known gaps](#known-gaps)).

1. **Frontend and backend are detachable.** The HTTP API is the only boundary between them.
2. **API contract first.** The OpenAPI spec generated from the Elysia schemas is the contract.
3. **Config from the environment.** Port, database, CORS origins and the client's API URL come from settings,
   not code.
4. **Clean shutdown.** Closing the app loses nothing silently, finishes in-flight requests and closes the
   database (see [Closing the app](#closing-the-app)).
5. **Stable data.** IDs are UUIDv7, and every record has `createdAt` and `updatedAt`.
6. **Migrations.** From the first release, every schema change ships with a drizzle-kit migration
   ([PRSP-44 design, D1](design/PRSP-44-data-foundation.md#decisions); see [Migrations](#migrations)).
7. **Domain logic outside routes and UI.** Markdown parsing, link/transclusion resolution, smelting
   and search logic live in framework-independent modules with unit tests. Routes and components stay
   thin.

### Known gaps

Where the code doesn't yet meet these principles: open issues labelled
[`infra`](https://github.com/Spudd1e/prospector/issues?q=is%3Aopen+label%3Ainfra) and
[`api`](https://github.com/Spudd1e/prospector/issues?q=is%3Aopen+label%3Aapi). The issues are the list;
this doc doesn't repeat them.

The client imports the server's `App` type for Eden. That's a type-only import (no runtime coupling), so it's
fine inside this repo.

## Stack

| Concern | Choice |
| --- | --- |
| Runtime, bundler, test runner | Bun (CI pins 1.4.5) |
| HTTP server | Elysia, with `@elysia/openapi` in non-production |
| API client | `@elysia/eden` Treaty, typed from `App` (exported by `src/server/index.ts`) |
| Database | SQLite via `bun:sqlite` + Drizzle ORM |
| Frontend | React 19, react-router-dom 7, Tailwind CSS 4, shadcn/ui (Radix), lucide-react |
| Markdown editor | CodeMirror 6 (`@uiw/react-codemirror`, `@codemirror/lang-markdown`, `@codemirror/language-data`), [PRSP-10 design, D1](design/PRSP-10-markdown-editor.md#decisions) |
| Migrations | drizzle-kit (dev) generates them; `sqlite/migrate.ts` applies them at startup |
| Desktop shell | Electrobun (exact version), optional; see [Desktop development build](#desktop-development-build) |
| CI | GitHub Actions: `check` job (typecheck → migrations check → test → build), then `e2e` job (`.github/workflows/ci.yml`; see [Testing](#testing)) |

## Code layout

```
src/
  types/              Shared domain types + Elysia validation schemas (used by server and client)
  server/
    index.ts          Web entry: passes index.html to startServer (unless SERVE_CLIENT=false),
                      exports `App` type
    start.ts          startServer: createApp from the environment, listens on PORT (default 3000)
                      and HOST, starts the Trash sweep
    app.ts            createApp: Elysia app, OpenAPI outside production, native routes when given a
                      client (`/api/*` → Elysia, `/*` → index.html); never imports `client/`
    cors.ts           Refuses other origins on /api; CORS headers for CORS_ORIGINS
    token.ts          Requires the access token on /api when API_TOKEN is set
    trash-sweep.ts    Purges expired Trash at startup and daily (TRASH_RETENTION_DAYS)
    routes/           One Elysia plugin per resource, grouped under /api
    db/
      repository.ts   StorageRepository contract (per-entity repositories)
      search.ts       Search behaviour shared by drivers (weights, result shaping)
      drivers/
        index.ts      Picks the driver from DB_DRIVER (only sqlite today)
        sqlite/       client.ts (connection), schema.ts (Drizzle), migrate.ts + migrations/,
                      live.ts (soft-delete filters), one repo per entity, search.ts (FTS5 query)
    test/             Test preload (in-memory DB), request helpers, the search contract suite
  client/
    index.html        Entry point, bundled by Bun's HTML imports
    frontend.tsx      Mounts the React app and renders App
    App.tsx           Router and layout shell
    Views/            Pages and page-level components
    components/       Feature components (navigation, editor) and shadcn/ui primitives
    services/         Eden Treaty client and per-entity service wrappers
    lib/              Client logic kept out of components so it can be unit-tested: theme and palette,
                      quick jump, search highlight, Nugget lists and drafts, tags, unsaved work, dates
    styles/           globals.css: the palette tokens, fonts and base styles
desktop/              The Electrobun shell: main process, its settings and bundle config. Imports
                      from src/; src/ never imports from it
scripts/              Client build and the e2e runner (what e2e executes)
tools/                Seed, bench, icon, migration-check and CI helper scripts (e2e never runs them)
e2e/                  Playwright specs (*.e2e.ts); pages/ = page objects, support/ = API seeding, routes, fixtures
```

Path alias: `@/*` → `src/*`.

## Data model

```mermaid
erDiagram
  SHAFT ||--o{ VEIN : contains
  VEIN ||--o{ NUGGET : contains
  SHAFT { text id PK
          text title
          text kind "shaft" }
  VEIN { text id PK
         text shaftId FK
         text title
         text kind "vein" }
  NUGGET { text id PK
           text veinId FK
           text title
           text content "Markdown"
           json tags "string[]"
           text kind "nugget" }
  NUGGET ||--o{ NUGGET_LINK : "links from"
  NUGGET_LINK { text sourceId FK
                text targetId "no FK" }
  INGOT ||--o{ INGOT_SOURCE : "is made of"
  INGOT { text id PK
          text title
          text description "optional"
          text kind "ingot" }
  INGOT_SOURCE { text ingotId FK
                 text nuggetId "no FK"
                 int position }
```

- **Ingots** live in the Vault, outside the Shaft > Vein > Nugget tree: no parent column. An Ingot is
  read only and made of an ordered list of source Nuggets (`ingot_sources`, unique on
  `(ingotId, position)` and `(ingotId, nuggetId)`). `ingotId` cascades on a purge; `nuggetId` has no
  foreign key, so a Nugget purged for good leaves its row, read back as a `missing` source (a trashed
  Nugget reads as `trashed`, a normal one as `live`). An Ingot's `tags` are the union of its live
  sources' tags, computed on read. The repository (`IngotRepository`, `sqlite/ingot.ts`) replaces the
  whole source list in one transaction and rejects a source that isn't a live Nugget
  (`SourceNotFoundError`). Routes are under [API](#api); the Vault, smelting and resmelting UI is under [Frontend](#frontend).

- **Links between Nuggets** are ordinary Markdown in `Nugget.content`: `[text](url)` or a bare URL, where
  the URL is a Nugget page (`/shafts/:shaftId/veins/:veinId/nuggets/:nuggetId`, relative or on any host).
  Only the Nugget id names the target, so a moved target still counts. `src/types/links.ts` finds them,
  ignoring code spans and fenced blocks. Creating a Nugget or saving its content rewrites
  its rows in `nugget_links` (unique per `(sourceId, targetId)`) in the same transaction
  (`sqlite/links.ts`). `sourceId` cascades on a purge; `targetId` has no foreign key, so a link to a purged
  Nugget reads as `missing`. Renaming, moving or deleting a target rewrites no content. Following one in the
  editor opens the Nugget in the app, and links to a trashed or missing target are marked (see the
  Markdown editor under [Frontend](#frontend)). The Nugget page's **Copy link** button (`CopyLinkButton`)
  copies the page's URL. Which Nuggets link to one is shown by its page's **Used in** flyover (see
  [Frontend](#frontend)).
- Every node has `id`, `title`, `createdAt`, `updatedAt` and a `kind` discriminator; `Node` is the union
  type `Nugget | Shaft | Vein | Ingot` (`src/types/nodes.types.ts`).
- IDs are UUIDv7 (`Bun.randomUUIDv7()`), so they sort by creation time. Timestamps are ISO-8601 strings.
- The schema declares `ON DELETE CASCADE` (Shaft → Veins → Nuggets) and `PRAGMA foreign_keys = ON` is
  set per connection. The cascade only fires on a hard delete (Trash purge); deleting through the API is
  a soft delete.

### Soft delete

Deleting a record moves it to the Trash ([PRSP-44 design, D2](design/PRSP-44-data-foundation.md#decisions)). Each node table
has two nullable columns, set together:

| Column | Meaning |
| --- | --- |
| `deletedAt` | When the row went to the Trash; `NULL` while live. |
| `deletionRootId` | Id of the record the user deleted: the row's own id for that record, the root's id for descendants deleted with it. |

- **Delete** marks the record and its *live* descendants with the same values, in one transaction
  (Shaft → its Veins → their Nuggets; Vein → its Nuggets). A descendant already in the Trash from an
  earlier delete keeps its own root. Deleting a missing or already-trashed record returns `false`.
- **Reads hide trashed rows.** Every repository query and parent check filters with `live(table)`
  (`sqlite/live.ts`), and selects through `shaftColumns`/`veinColumns`/`nuggetColumns`, which leave the
  soft-delete columns out, so they never reach the domain types or the API. A trashed record behaves as
  missing: `GET`/`PATCH`/`DELETE` → 404, and creating or moving a record under a trashed parent → 400.
- **Parent checks** run inside the write's transaction (`assertLiveParent`), so a trashed parent is caught
  even though its row, and so the foreign key, still exists.
- Anything that adds a query on these tables (links, search, Ingots) must use `live()` too.

**The Trash** (`TrashRepository`, `sqlite/trash.ts`) works on *deletion roots*: rows where
`id = deletionRootId`, i.e. records the user deleted directly. It's the one place that reads trashed rows,
so it doesn't use `live()`.

- **List:** roots newest first, each with its ancestors' ids and titles (a Vein's Shaft; a Nugget's Shaft
  and Vein, live or trashed) and how many descendants were deleted with it (`TrashEntry`,
  `src/types/trash.types.ts`). A deleted Ingot is a root of its own (`kind: "ingot"`, no ancestors, no
  descendants): its source rows aren't Trash records and stay for a restore.
- **Restore:** clears both columns on every row with that `deletionRootId`, in one transaction, so it brings
  back exactly what that delete removed; an earlier, separate delete underneath stays in the Trash. If the
  root's parent is in the Trash it throws `ParentInTrashError` (409) and the parent must be restored first.
- **Purge:** hard-deletes the root (an Ingot's source rows go with it); `ON DELETE CASCADE` removes its descendants, including older trash
  under it, which could no longer be restored anyway.
- **Retention:** `startTrashSweep()` (`src/server/trash-sweep.ts`) calls `purgeExpired()` at startup and every
  24 hours, purging rows that went to the Trash more than `TRASH_RETENTION_DAYS` (default 30) days ago. An
  invalid value stops startup. The sweep is idempotent.

### Search index

Shafts, Veins, Nuggets and Ingots are indexed with SQLite FTS5, created by hand-written SQL at the end of
`0000_baseline` (Drizzle doesn't model virtual tables or triggers, so none of it is in `schema.ts`). A
migration that rebuilds an indexed table drops its triggers and must create them again.

| Index | Columns (weight) |
| --- | --- |
| `shafts_fts`, `veins_fts` | `title` (1) |
| `nuggets_fts` | `title` (10), `tags` (5), `content` (1) |
| `ingots_fts` | `title` (10), `description` (2) |

- Each is **contentless** (`content=''`, `contentless_delete=1`, `detail=full`): the index only, no copy of
  the text; tokenizer `unicode61 remove_diacritics 2`. It needs SQLite 3.43 or newer (on macOS, Bun uses the
  system SQLite).
- Paths are shown, not indexed: a rename or move re-indexes nothing under it. An Ingot's tags, derived from
  its sources, aren't indexed either.
- `search_rows` (`rowid`, `kind`, `id`, unique on `(kind, id)`) gives each record a stable rowid: the node
  tables have text ids, so their own rowids can change on `VACUUM`.
- Triggers on each table (`<table>_search_insert`, `_update` for the indexed columns, `_delete`) keep both
  in step, including cascaded purges. A migration that rebuilds one of these tables drops its triggers and
  must create them again (a migration test checks).
- Trashed records stay indexed. The queries join to the tables and filter with `live()`, so delete and
  restore need no index work.

`bun run bench:search` seeds a throwaway database (10,000 Nuggets by default, with their Shafts, Veins and
500 Ingots) and reports query latency,
load, write cost and index size. It fails when the p95 of single queries reaches 100 ms or the
index is larger than the database without it; latency under load is reported only. It is not in CI.

### Migrations

- `schema.ts` is the only definition of the tables, apart from the [search index](#search-index). `bun run db:generate` (drizzle-kit, config in
  `drizzle.config.ts`) writes a SQL migration to `sqlite/migrations/`; migrations are committed.
- On startup, `migrateDatabase()` (`sqlite/migrate.ts`) applies pending migrations in one transaction and
  records them in `__drizzle_migrations` (the table Drizzle's tooling uses). It runs them with foreign keys
  **off**, then checks every foreign key before committing and rolls back if any row is orphaned. Drizzle's
  own `migrate()` isn't used: it keeps foreign keys on, so drizzle-kit's table-rebuild migrations
  (`DROP TABLE` + rename) would cascade-delete child rows. Foreign keys are turned back on afterwards.
  The flip side: `ON DELETE CASCADE` doesn't fire inside a migration, so a data migration that deletes
  parent rows must delete their children itself, or the orphan check rolls it back.
  Tests and the e2e server run the same path on their throwaway databases.
- **Backups:** with `DB_BACKUP_DIR` set (the desktop shell sets it; otherwise off), a database that already
  has a schema and has pending migrations is first copied there (`sqlite/backup.ts`, `VACUUM INTO`) as
  `<database name>-<last applied migration>.sqlite`. If the copy fails, startup stops with the database
  unchanged. The three newest versions are kept; retrying the same upgrade replaces its own copy. To restore,
  close the app and copy a backup over the database file.
- The baseline (`0000_baseline`) is frozen: users' databases have already run it, so it is never edited. A
  schema change is a new migration (`bun run db:generate`), which upgrades existing databases in place.
  `sqlite/frozen-migrations.sha256` (outside `migrations/`, which the desktop bundle copies) lists the SHA-256 of every frozen migration; add a migration's line in
  the PR that adds it and never change an existing line. A test (`migrate.test.ts`) upgrades a baseline
  database with rows in every table and checks they, the foreign keys and the search index survive.
- `bun run db:check` (runs in CI and `check.sh`) fails when `schema.ts` has changes with no migration, and
  when a migration listed in `frozen-migrations.sha256` was edited or removed.
- Input validation schemas (`*CreateInputSchema`, `*UpdateInputSchema`) are Elysia `t` schemas defined
  next to the types, so the route validation, OpenAPI docs and Eden client types share one source.

## Storage abstraction

All data access goes through `StorageRepository` (`src/server/db/repository.ts`), which groups one
repository per entity:

```ts
interface StorageRepository {
  nuggets: NuggetRepository; // + getByVeinId
  veins: VeinRepository;     // + listVeins, listByShaftId
  shafts: ShaftRepository;   // + listShafts
  ingots: IngotRepository;   // list, listByNugget, getById, create, update, setSources, delete
  links: LinkRepository;     // get(nuggetId): outgoing and incoming Nugget links
  trash: TrashRepository;    // list, restore, purge, purgeExpired
  search: SearchRepository;  // search(q, { limit, nuggetTitles? })
}
// the node repositories extend BaseRepository: getById, create, update, delete
```

Routes only see `db` (`drivers/index.ts`), never Drizzle, so a new backend means adding a driver that
implements the contract and a `DB_DRIVER` case.

**Search** is split so drivers behave alike. A driver implements only a `SearchIndex` (`db/search.ts`), one
finder per kind: match every term, the last also as a prefix, ignoring case and accents, treating terms as
plain text; skip trashed records; score by `SEARCH_WEIGHTS`, newest first on ties; and, when asked for
`titleOnly`, match in the title alone with the shortest titles first. `searchRepository()` wraps it with
everything else: reading the query (`searchTerms`, which drops words with no letter or number; a query left
empty finds nothing), asking each finder both ways so a title match is never cut by the limit, ordering,
cutting to the limit and adding snippets (`searchSnippet`, `db/snippet.ts`).

**Order:** exact titles, then titles with every word (the last as a prefix), then everything else
(`titleTier`); within a group by score, then newest. Score alone isn't enough: a word found in at least half
the rows of an index scores almost nothing, which is common in the small Shaft and Vein indexes. Every driver runs `describeSearchContract` (`test/searchContract.ts`).
SQLite's finders turn the terms into an FTS5 expression (`toFtsQuery`, `types/search.ts`) and score with
`bm25`. Each index has its own word statistics, so scores of different kinds are only roughly comparable.

## API

All routes are under `/api`. Errors return `{ error: string }` with the matching status. Paths answer the
same with or without a trailing slash. An unknown `/api` path gets `404 { error: "Not Found" }` (a global
`onError` in `routes/index.ts`), never the SPA. `src/server/index.ts` makes this work by registering `/api` and `/api/*` as native `Bun.serve`
routes that hand the request to Elysia's router: Elysia's own native routes match paths exactly, so anything
else would fall through to the `/*` index.html route (PRSP-25).

**Error handling.** Drivers raise domain errors (`src/server/db/errors.ts`): a create or move whose
parent doesn't exist or is in the Trash throws `ParentNotFoundError`. One shared Elysia plugin,
`errorHandler` (`routes/errors.ts`), is mounted first in the `/api` group (and in the route-test app) and
maps them to responses: `ParentNotFoundError` and `SourceNotFoundError` (an Ingot source that isn't a live Nugget) → 400; any other unhandled error → 500
`{ error: "Internal Server Error" }`, logged server-side with no stack or SQL in the body. Elysia's own
validation (422), parse (400) and not-found (404) errors keep their default handling. Routes still return
404 themselves when a lookup finds nothing.

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/api/shafts` | All Shafts |
| POST | `/api/shafts` | Created Shaft (201) |
| GET | `/api/shafts/:id` | One Shaft (404 if missing) |
| PATCH | `/api/shafts/:id` | Updated Shaft. 404 if missing, 422 if invalid. |
| DELETE | `/api/shafts/:id` | 204; the Shaft, its Veins and their Nuggets go to the Trash. 404 if missing or already deleted. |
| GET | `/api/veins?shaftId=` | Veins, optionally filtered by Shaft |
| GET | `/api/veins/:id` | One Vein (404 if missing) |
| GET | `/api/veins/:id/nuggets` | `NuggetSummary` list of the Vein's Nuggets: `{ id, title, tags, updatedAt, snippet }`, no content. `snippet` is a plain-text preview of about 160 characters (`db/snippet.ts`). |
| POST | `/api/veins` | Created Vein (201). An unknown `shaftId` returns 400. |
| PATCH | `/api/veins/:id` | Updated Vein; a new `shaftId` moves it. 404 if missing, 400 for an unknown `shaftId`, 422 if invalid. |
| DELETE | `/api/veins/:id` | 204; the Vein and its Nuggets go to the Trash. 404 if missing or already deleted. |
| GET | `/api/nuggets` | Live Nuggets across all Veins: `{ items, total, nextCursor }`, 20 at a time; each item is a `NuggetSummary` plus `veinId`, `veinTitle`, `shaftId`, `shaftTitle`. Query: `q` (every word in title or content, any case, `types/search.ts`), `veinId` (only that Vein), `currentVeinId` (its matches first), `tags` (comma separated, all required), `cursor`, `all=true` (every match at once). Newest `updatedAt` first. The cursor is a keyset (`db/cursor.ts`); a bad one, or one reused with another `currentVeinId`, is 400. This `q` is a substring match that doesn't use the search index, so it finds the middle of words; it reads every live Nugget in memory. |
| GET | `/api/search` | `{ items: SearchResult[] }`: full-text matches, best first. Query: `q` (every word must match, the last also as a prefix; case and accents ignored; blank finds nothing), `limit` (1 to 50, default 20; otherwise 422), `nuggetTitles=true` (only Nuggets with every word in the title). Shafts and Veins match by title, Nuggets by title, tags or content, Ingots by title or description; all kinds are ordered together: exact titles first, then titles with every word, then the rest (see [Storage abstraction](#storage-abstraction)). Each item is `{ kind, id, title, snippet }`, plus `shaftId` and `shaftTitle` for Veins and Nuggets and `veinId` and `veinTitle` for Nuggets. `snippet` is about 160 plain-text characters around the first matched word of a Nugget's content or an Ingot's description, or its start when that has none; `""` for Shafts and Veins. No pagination. |
| GET | `/api/nuggets/:id` | One Nugget (404 if missing) |
| POST | `/api/nuggets` | Created Nugget (201). An unknown `veinId` returns 400. Tags are saved normalised (lowercase, trimmed, spaces to hyphens, no repeats; `types/tags.ts`), on PATCH too; a tag containing a comma is 422. |
| PATCH | `/api/nuggets/:id` | Updated Nugget; a new `veinId` moves it. 404 if missing, 400 for an unknown `veinId`, 422 if invalid. |
| DELETE | `/api/nuggets/:id` | 204; the Nugget goes to the Trash. 404 if missing or already deleted. |
| GET | `/api/nuggets/:id/ingots` | `{ id, title }[]`: the live Ingots this Nugget is a source of (the Ingots in the Used in flyover). 404 if the Nugget is missing. |
| GET | `/api/nuggets/:id/links` | `{ outgoing, incoming }`. `outgoing`: `{ id, state, title?, veinId?, shaftId? }` in the order first written; `state` is `live` (with the current title and path ids), `trashed` (title only) or `missing`. `incoming`: `{ id, title, veinId, shaftId }` of the live Nuggets linking here, by title. 404 if the Nugget is missing or trashed. |
| GET | `/api/tags` | `string[]`: every tag on a live Nugget, once, alphabetically. There is no separate tag table. |
| GET | `/api/ingots` | The Vault: `IngotSummary[]`, newest first, with `sourceCount` and the derived `tags`, no sources |
| GET | `/api/ingots/search` | `{ items: IngotSummary[], total, nextCursor }`: live Ingots whose combined tags include all of `tags` (comma separated), most recently updated first, 20 at a time with the same keyset `cursor` as `/api/nuggets`. |
| GET | `/api/ingots/:id` | One Ingot with its sources in order. A live source carries its Nugget's current `title`, `content`, `veinId` and `shaftId` (to link to it); a `trashed` or `missing` one is a placeholder. `tags` is the union of the live sources' tags. 404 if missing. |
| POST | `/api/ingots` | Smelts `nuggetIds` (ordered, no repeats) into an Ingot (201). 400 for an unknown or trashed Nugget, 422 if invalid; `tags` in the body are ignored. |
| PATCH | `/api/ingots/:id` | Updated Ingot (title, description). 404 if missing, 422 if invalid. |
| PUT | `/api/ingots/:id/sources` | The resmelt: replaces the whole ordered source list. A source the Ingot already has may stay even if its Nugget is trashed or gone. 404 if missing, 400 for a newly added Nugget that is unknown or trashed, 422 for a repeat. |
| DELETE | `/api/ingots/:id` | 204; the Ingot goes to the Trash (its Nuggets are untouched). 404 if missing or already deleted. |
| GET | `/api/trash` | `TrashEntry[]`: deletion roots, newest first |
| POST | `/api/trash/:id/restore` | The restored record. 404 if `id` isn't a deletion root, 409 if its parent is in the Trash (an Ingot has no parent, so it never is). |
| DELETE | `/api/trash/:id` | 204; permanently deletes the root and everything under it. 404 if `id` isn't a deletion root. |

"Missing" includes records in the Trash, and "unknown" parents include trashed ones (see
[Soft delete](#soft-delete)).

`PATCH` bodies are partial (`*UpdateInputSchema`): only the fields sent change, and every update sets
`updatedAt`, even with an empty body.

Interactive docs: OpenAPI is served by `@elysia/openapi` in development (`/openapi`).

## Request flow

```mermaid
sequenceDiagram
  participant C as React (ShaftService)
  participant E as Eden Treaty
  participant R as Elysia /api/veins
  participant D as SqliteDriver
  C->>E: app.api.veins.get({ query: { shaftId } })
  E->>R: GET /api/veins?shaftId=…
  R->>R: validate query (t schema)
  R->>D: db.veins.listByShaftId(shaftId)
  D-->>R: Vein[]
  R-->>E: 200 JSON
  E-->>C: { data, error } (typed)
```

## Frontend

- `App.tsx` sets up a data router (needed for `useBlocker`) with one catch-all route; `<Routes>` inside it
  match the pages. It follows the address bar unless whatever hosts the page sets
  `window.PROSPECTOR_ROUTER = "memory"` (`lib/appRouter.ts`), which starts on `/` whatever the address and
  keeps the path in memory, so there is no reload or deep link. Routes mirror the hierarchy:
  `/shafts/:shaftId/veins/:veinId/nuggets/:nuggetId`. The Shaft and Vein routes render `Home`; the
  Nugget route renders the `Nugget` page (title, tags, editable content, not-found state). Its
  Details button opens `NuggetDetailsDialog` (a right-hand flyover, `Sheet`): edit title and tags (`TagPicker`, a
  combobox over `GET /api/tags` that also creates tags; its rules are in `lib/tagPicker.ts`), move
  to another Vein, delete (to the Trash). Changes are saved only by Save; closing with unsaved ones asks
  first (`lib/nuggetDraft.ts`). API errors are shown in the dialog. The breadcrumb
  refetches titles on every navigation (`location.key`), so a save navigates in place to refresh it.
- `/vault` renders the `Vault` page: the Ingots as cards (title, description, source count, derived tags),
  newest first, with the shared empty, loading and error states. A details button per card opens
  `IngotDialog` (rename, description, delete to the Trash). There is no New button: Ingots are made by
  smelting Nuggets. It refetches on each `location.key` like the other pages. A card opens the Ingot.
- `/vault/:ingotId` renders `IngotPage`: the title, description, derived tags, then each source as a
  section (the Nugget's title, an Open source link, its content). The content is a `MarkdownEditor` with
  `readOnly` and `inline` (rendered live preview, no toolbar or plate, not editable), so the text is edited
  only on its own Nugget's page and shows its current version on every view. A trashed or purged source
  shows a placeholder instead. A **Resmelt** button turns the sources into a draft list
  (`ResmeltEditor`, built on the shared `ReorderableList`: drag or Move up/down, Remove): reorder, remove any
  source (a deleted or missing Nugget too), or Add Nuggets through `NuggetPicker` (Shafts, Veins and
  Nuggets, each loaded when opened; Nuggets already in the Ingot are shown as taken). Save sends the whole
  list through `PUT /api/ingots/:id/sources`; Cancel drops the draft.
- The sidebar has a **Vault** section under the mine tree (`VaultSection.tsx`): a flat list of Ingots, not
  part of the ARIA tree (an Ingot has no parent or children), with the open one highlighted
  (`aria-current`). It refetches on each `location.key`, keeps what it shows if a refresh fails, and
  has its own error state with Try again. The breadcrumb on `/vault` reads Prospector › Vault, and on an
  Ingot Prospector › Vault › its title (`parseVaultPath` in `breadcrumbPath.ts`; the Shaft switcher
  is not shown there).
- The Shaft list (`Home`) has a New shaft button and a details button per card. Both open
  `ShaftDialog` (create, or rename and delete; delete tells the user the contents go to the Trash). After
  a change `Home` reloads the list and navigates in place so the breadcrumb refetches.
- A Shaft's Vein list works the same way with `VeinDialog` (create in the current Shaft; rename, move
  to another Shaft via the Shaft select, delete). A moved or deleted Vein leaves the list on reload.
- A Vein's page (`VeinOverview`) lists its Nuggets as cards (`NuggetCard`: title as a link stretched over
  the card, snippet, tag chips, updated date) from `GET /api/veins/:id/nuggets`. A filter box asks
  `GET /api/nuggets?veinId=&q=&all=true` (`useVeinFilter`, after a pause in typing; the previous cards stay
  until it answers), so it matches title and whole content exactly as the smelt page's search does: every
  word, anywhere in a word, ignoring case and accents. Sorting (recently updated or title) is client-side, in
  the pure `lib/nuggetList.ts`, and remembered per device under `prospector.nuggetSort`. The Eden client is
  created with `parseDate: false`, so API dates stay the ISO strings the types say (by default Eden turns
  any date-looking string, such as a Nugget titled `2026-12-06`, into a `Date`).
- **Smelting:** `/smelt` (`Views/pages/Smelt.tsx`), outside the Shaft tree, builds an Ingot from Nuggets in
  any Vein. It opens from the sidebar, the Vault, and a Vein page: its Smelt button, or a Select toggle
  that turns the cards into checkboxes and passes the picks along in click order. The list comes from
  `GET /api/nuggets` (`useNuggetSearch`, Load more); from a Vein (`?vein=`) it shows that Vein until you
  search, then every Vein with that one first (`lib/smeltSearch.ts`). Picks are kept across searches,
  ordered in the shared `ReorderableList`, and created through `POST /api/ingots` with a title and
  optional description. A tag filter (`?tag=`, `TagPicker`) works alongside search; **Select all N** takes
  everything the filters match (`all=true`), and **Clear selection** empties it. The tag page's **Smelt
  these** opens it with every matching Nugget selected. Leaving with picks or text asks first (`useBlocker`, and the browser's own prompt
  on reload or close).
- **Tags:** `/tags` (`Views/pages/Tags.tsx`) lists what has all the chosen tags: Ingots (by combined tags,
  `GET /api/ingots/search`) above Nuggets (`GET /api/nuggets`), each with its own count and Load more
  (`usePagedList`). The choice is in the address (`?tag=a&tag=b`, `lib/tagLinks.ts`), picked with `TagPicker`
  without Create. Tag chips (`TagList`) on Nugget cards, the Nugget and Ingot pages and the Vault link there;
  on the tag page they add to the choice. They are plain text on the smelt page, in Select mode and while
  resmelting, where leaving would lose work.
- The Nugget page's **Used in N** button (`UsedInFlyover`, a `Sheet`) counts and lists the other Nuggets
  that link to this one (`incoming` from `GET /api/nuggets/:id/links`) and the Ingots it is a source of
  (`GET /api/nuggets/:id/ingots`), each opening on click. It reads them with the page, on a new location key
  and when it opens. Outgoing links aren't listed: they are in the text.
- The Vein page's New nugget button (`NewNuggetButton`) creates an "Untitled" Nugget and
  navigates to it with router state `{ newNugget: true }`, which opens the details panel on the title
  once (the page clears the state so a reload doesn't reopen it).
- **Quick jump** (`components/navigation/QuickJump.tsx`, mounted in the shell): ⌘K on a Mac, Ctrl+K elsewhere,
  opens a search over everything from any page, the editor included; it stays closed while another dialog or
  flyover is open. It calls `GET /api/search` 120 ms after typing stops and drops answers to a query that has
  since changed, keeping the previous results until the new ones arrive. ↑/↓ select, Enter (once the results are for what is typed) or a click opens the
  result's page, Esc closes and returns focus. Each result shows its type, path (`lib/quickJump.ts`) and
  snippet, with matched words bolded (`lib/searchHighlight.ts`, which splits words as the server does and
  renders text only).
  The header's search box (in `BreadcrumbTracker`) is another way in, not a search of its own: clicking or
  focusing it opens quick jump, and typing in it carries the text over. Its placeholder shows the shortcut
  (`shortcutHint`). Closing returns focus to the box without reopening, and so does returning to the window.
- `BreadcrumbTracker` derives the breadcrumb trail from the URL and fetches titles via services; it
  refetches the Shaft list on every navigation (`location.key`).
- **Sidebar** (`components/navigation/Sidebar.tsx`, left of `<main>` from 768px up): a WAI-ARIA tree of
  Shafts, Veins and Nuggets. Levels load lazily from the existing endpoints (`loadShafts`, `loadVeins`,
  `loadVeinNuggets`) when expanded, and the path to the open page (its Shaft and Vein) is expanded and the
  deepest node highlighted (`aria-selected`/`aria-current`). Clicking a row opens its page; the chevron only
  toggles it. It refetches the Shafts and every expanded node on each `location.key` change, so anything
  that navigates (a dialog saving, the Trash restoring, creating a Nugget) updates it; a failed refresh
  keeps what is shown (`keepLastGood`). Which rows are visible, the active key and what each key does
  (arrows, Home/End, Enter, Space, per the ARIA tree pattern) are the pure `treeModel.ts`. The width
  (200-480px, default 280), the collapsed state and the expanded nodes are kept per device in
  `localStorage` (`prospector.sidebar.layout`, `prospector.sidebar.expanded`; reads and writes are
  guarded, bad values fall back to the defaults). A drag handle (`role="separator"`, arrow keys, double-click
  resets) resizes it and a header button hides it; the clamping and parsing are the pure `sidebarLayout.ts`,
  the state is `useSidebarLayout` in `App`.
  Each row has a `…` button (and right-click, or the Menu key / Shift+F10) opening `TreeRowMenu`: Shaft:
  new Vein, rename, delete; Vein: new Nugget, rename, move, delete; Nugget: rename, move, delete
  (`treeActions.ts`). The actions open the same `ShaftDialog`, `VeinDialog` and `NuggetDetailsDialog` as the
  pages, in their controlled mode (`open`/`onOpenChange`, no trigger). A "New shaft" button sits at the
  bottom. Veins and Nuggets can also be dragged onto another Shaft or Vein to move them (`canDrop`). After
  any change the tree refetches through a new location key; if the open page moved or was deleted, the
  sidebar navigates to its new path or its parent.
  **All / Nuggets / Ingots** buttons at the top filter it: Nuggets hides the Vault section, Ingots hides the
  tree and "New shaft"; the Tags and Smelt links always show. Opening a page the filter would hide switches
  it to All (`filterForPath` in `sidebarFilter.ts`). It is kept per device (`prospector.sidebar.filter`).
- **Markdown editor** (`components/editor/`): `MarkdownEditor` edits one Markdown string (the stored
  `Nugget.content`). Built-in behaviour is CodeMirror extensions in `extensions/` (`livePreview`,
  `headingLevel`, `emphasisPairs`, `linkPopover`); the `extensions` prop appends more. The Nugget page puts a toolbar (save status on the left; formatting chip and the Used in, Copy link and Details buttons, then Markdown features (`MarkdownHelp`, a dialog listing the supported syntax from `markdownFeatures.ts`) on the
  right) above a document plate holding the title, tags and text. The editor uses CodeMirror's `theme="none"`: its colours, fonts and
  radii (including code-block highlighting, `tokenColours`) come from the palette tokens, and headings keep the
  case the user typed. Live preview is the only mode (no source toggle).
  The parser is `markdownLanguage` (GFM). `livePreview` styles headings, bold,
  italic, inline code, inline links and bare URLs, bullet task lists (a checkbox widget; clicking rewrites `[ ]` /
  `[x]`), blockquotes, horizontal rules and fenced code blocks over the visible range as soon as the
  Markdown parses, and always hides their markers, on the cursor line too (atomic ranges). Backspace
  with only hidden markers before the cursor joins the line above and keeps them, except a line-start
  heading, quote, task or rule marker, which it removes (unwrapping the line). A link, and a fenced code
  block's fences, show raw while the cursor is inside so the URL and language stay editable. In source
  mode a chip beside the toggle lists the formatting at the cursor, innermost first (heading level,
  bold, italic, code, link); `formatAt` (`extensions/formatAtCursor`) computes it from the syntax tree.
  Clicking a rendered inline link or bare URL opens a popover (`linkPopover`) to edit its text and URL, which rewrites
  `[text](url)` in place (a bare URL takes that form once given a text); Ctrl+click or ⌘+click on a link or bare URL follows it instead, as does a plain click where the editor is read only (the Ingot page). Following (`followLink`), also what "Open link" does, opens a Nugget page URL inside the app, whatever its host, and an http(s) or mailto URL in a new tab; other addresses do nothing. Typing `[[` and part of a title (`linkCompletion`, `@codemirror/autocomplete`) suggests Nuggets from `GET /api/search?nuggetTitles=true`, each with its Shaft and Vein, except in code; picking one inserts an ordinary `[Title](/shafts/…/veins/…/nuggets/…)` link. **Headings** (`headings`) are addressed by a slug of their text (lower case, spaces as hyphens, repeats numbered `-2`, `-3`; none inside code), worked out when needed, so renaming a heading changes it. A Nugget page URL ending `#slug` opens that Nugget scrolled to the heading, and a bare `#slug` scrolls within the document that holds it (on the Ingot page, within that source); an unknown slug goes to the top. `[[Title#` lists that Nugget's headings and inserts `[Title › Heading](…#slug)`; `[[#` lists the current document's and inserts `[Heading](#slug)`, or suggests Nuggets titled that way when no heading matches. A `#` typed against a finished Nugget link, after it or at the end of its text, lists that Nugget's headings and points the link at the one picked, keeping text that isn't its title. In live preview, links to a trashed or missing Nugget are marked (`brokenLinks`, fed per Nugget from `GET /api/nuggets/:id/links` by `useBrokenLinks`, on the Nugget and Ingot pages; checked again after a save or a restore). A Nugget page reached at an old Shaft or Vein replaces its address with the current one (`useCurrentNuggetPath`); no content is rewritten. Auto-save is `useDebouncedSave` over the plain `createAutosaver` (debounced
  ~800 ms, on blur and on unmount, never overlapping, retried after a failure); the Nugget page supplies
  the save, `NuggetService.updateNugget` (`PATCH /api/nuggets/:id`). Design record:
  [design](design/PRSP-10-markdown-editor.md).
- **Theme** (`styles/globals.css`, `lib/palette.ts`): colours, fonts, radius and ornament are CSS variables, one
  set per palette, mapped into Tailwind through `@theme inline` (shadcn names such as `--background`,
  `--primary`, `--border`, plus `--sunk`, `--text-accent` (as `text-highlight`), `--heat`, `--ok`, `--plate`
  (as `shadow-plate`) and the fonts; `--rivets`, `--scrim`, `--track`, `--head-tf` and `--head-wt` are plain
  CSS variables). Three palettes: **Forge** (dark; also `:root`),
  **Plain dark** and **Plain light** (fixed amber accent from `--accent-base`). The active palette is a class on
  `<html>` (`palette-forge`, `palette-plain-dark`, `palette-plain-light`; dark ones also carry `dark` for
  Tailwind's `dark:` variants). The theme choice is a palette or `device` (**Match device**, the default),
  which applies Plain dark or Plain light from `prefers-color-scheme` and follows it as it changes (Plain
  light if it can't be read); before the script runs, CSS gives the blank page the matching Plain
  background. The choice is read and written through the asynchronous
  `PreferenceStore` interface (`lib/themePreference.ts`), which on the web is `localStorage` under
  `prospector.palette`. A synchronous cache (the same key) is applied from `frontend.tsx` before React's first
  render; a theme the store then loads replaces and re-caches it, unless one was picked meanwhile; a failed load
  or save keeps the theme in use. Unknown values fall back to `device`. The entry point creates the preference and
  provides it through `ThemeContext` (`lib/themeContext.ts`), so another shell can supply its own store and
  cache. New code uses the token
  classes (`bg-background`, `text-muted-foreground`, `text-highlight`, ...) rather than fixed colours: no screen
  hard-codes a colour (the one exception is the destructive button's white text on its token background),
  so every palette restyles the whole app, header included. The shared primitives (`components/ui/`: `button`, `input`, `select`,
  `textarea`, `card`, `chip`) read only these tokens. No native control is left unstyled: every dropdown (the breadcrumb's shaft, vein and nugget switchers, the Shaft and Vein
  pickers in the dialogs) is the Radix-based `Select`, checkboxes (forms and the editor's task box) share the
  `.themed-checkbox` class in `globals.css`, and each palette sets `color-scheme` and the scrollbar colours. Button keeps the shadcn variant names: `default` is the
  design's primary (brass gradient and bevel in Forge, flat accent in Plain, from `--primary-grad`,
  `--primary-edge` and `--primary-shadow`), `outline` its ghost, `destructive` its danger; sizes `default` 44px
  and `sm` 34px. `chip` has `default`, `accent`, `ok` and `heat` tones. `dialog` and `sheet` wrap Radix Dialog (focus trap,
  Escape and backdrop close, focus returned to the opening `DialogTrigger`, labelled by the title) styled with
  the tokens: `Dialog` for short create and confirm steps (the Shaft and Vein dialogs), `Sheet`
  as the right-hand flyover for details and secondary views (the Nugget details panel, with a header, a
  scrolling body and a footer; the Trash reuses it). A dialog or flyover ignores close requests
  while its save or delete is in flight. The header has a Trash button
  (`components/trash/TrashFlyover.tsx`) opening a flyover over `GET /api/trash` (`TrashService`): each
  deleted record with its kind, original location (`lib/trash.ts`), deleted date and what went with it,
  Restore, and Delete forever behind an inline confirmation. A restore blocked by a trashed parent (409)
  says which parent to restore first, from the entry's own ancestors; after a restore the header bumps
  the location key so the page behind refetches (`Home` refetches its lists on `location.key`). There
  is no `/trash` route. The retention period is mentioned as "30 days unless configured otherwise": the
  client doesn't know `TRASH_RETENTION_DAYS`. The header also has a Settings button
  (`components/settings/SettingsDialog.tsx`) that opens a modal whose only setting is Theme: a shadcn `Select`
  over `THEME_OPTIONS` (`lib/palette.ts`) that applies and saves the choice immediately. Fonts (Cinzel, IBM Plex Sans and
  Mono) are self-hosted through `@fontsource`; there is no third-party font request.
- Services (`src/client/services/`) wrap Eden calls and return `data` (or `null` on error), keeping
  components free of HTTP details. The reads that pages render (`loadShafts`, `loadVeins`,
  `loadVeinNuggets`, `loadNugget`) return a `LoadResult` (`ok`, `not-found` for a 404, or `failed` for
  any other error or a network failure), so a page can tell a missing record from a failed load.
- Mine views show their state with the shared `StateMessages` (`LoadingState`, `LoadError` with Try
  again, `EmptyState` with the create action): an empty mine ("No Shafts yet" with New shaft), an empty
  Shaft ("No Veins in this Shaft yet" with New vein), an empty Vein ("No nuggets in this vein yet" with
  New nugget in the header), a failed load of the Shafts, a Shaft's Veins, a Vein's Nuggets or a Nugget
  (error and retry), and not-found for an unknown Shaft, Vein or Nugget.
- The Eden client's base URL (`services/apiBaseUrl.ts`) is the page's origin, so it calls whichever server
  served the page, unless overridden (see [Build and run](#build-and-run)).

## Testing

- `bun test`, with `src/server/test/setup.ts` preloaded (`bunfig.toml`) to set `DB_PATH=:memory:`, so tests
  never touch `prospector.sqlite`.
- Driver tests (`db/drivers/sqlite/*.test.ts`) exercise repositories against the in-memory DB; route tests
  (`routes/*.test.ts`) call `apiRoutes.handle()` through `request()` in `test/helpers.ts`.
- Client logic with no DOM dependency is unit-tested beside its source (e.g. `breadcrumbPath.test.ts`).
- End-to-end: Playwright (`bun run test:e2e`, Chromium). `playwright.config.ts` starts a fresh server on
  port 3100 with a throwaway DB at `e2e/.tmp/e2e.sqlite`. Specs are `*.e2e.ts` so `bun test` ignores them;
  page objects live in `e2e/pages/`, and API seeding, route builders and fixtures in `e2e/support/`.
  `test:e2e` runs through `scripts/e2e.sh`, which on Linux gives the run a loopback-only network (`unshare`)
  where allowed, because Chromium drops requests when the machine's network changes. So no test may rely on
  the internet; `playwright test` run directly, and UI mode, use the machine's network.
  In CI the `e2e` job runs after `check` passes, on pushes to `main` and on PRs, except PRs whose changed files are all on the
  allowlist in `tools/needs-e2e.sh`: `docs/`, `tools/`, `*.md`, `*.test.ts`, `.gitattributes`, `LICENSE` and
  `frozen-migrations.sha256`. `scripts/` is not on it: `test:e2e` runs `scripts/e2e.sh` and the build uses `scripts/build-client.ts`. A failed test is retried on its own up to twice: failing all three attempts fails the
  job, passing on a retry is reported as flaky and leaves it green. Either way the HTML report and traces are
  uploaded as the `playwright-report` artifact.
- What to test at which level: see the Testing section of `AGENTS.md`.

## Build and run

| Command | Does |
| --- | --- |
| `bun dev` | Server with hot reload, SQLite driver |
| `bun run build` | `build.ts`: bundles every `src/**/*.html` into `dist/` (minified, Tailwind plugin) |
| `bun run dev:desktop` | Builds the client into `desktop/.client` and runs the desktop development build |
| `bun run build:installer` | The `stable` channel installer for this platform, into `desktop/artifacts/` |
| `bun run typecheck` | Type check |
| `bun run test:e2e` | Playwright e2e suite (`test:e2e:ui` for UI mode) |
| `bun run db:generate` | Generate a migration from changes to `schema.ts` |
| `bun run db:check` | Fail if `schema.ts` has changes with no migration |
| `bun run bench:search` | Benchmark search on a throwaway database |

Config: `DB_DRIVER` (default `sqlite`), `DB_PATH` (default `prospector.sqlite`), `DB_BACKUP_DIR` (default
unset; see [migrations](#migrations)), `PORT` (default `3000`),
`HOST` (the only address to listen on; unset, Bun's default, which is every address),
`TRASH_RETENTION_DAYS` (default `30`), `SERVE_CLIENT` (default `true`), `CORS_ORIGINS` (default unset), `API_TOKEN` (default unset).

`SERVE_CLIENT=false` runs the API only: paths outside `/api` return 404, apart from `/openapi` outside
production. Any value other than `true`, `false` or empty stops startup.

### Who may call the API

`server/cors.ts` applies to `/api` only. A browser request whose `Origin` is neither the server's own host
and port nor, with `SERVE_CLIENT=false`, listed in `CORS_ORIGINS` gets a 403 and is not run. A request without an `Origin` header is
let through, so this keeps other websites out but is not authentication. "Own" means matching the request's
`Host` header, which is not checked itself, so DNS rebinding is not covered.

`CORS_ORIGINS` applies only with `SERVE_CLIENT=false`, for a client served from elsewhere. While this
server serves the web client, the list is ignored (startup warns if it is set) and only the server's own
origin is accepted. A proxy in front of it must therefore preserve the `Host` header, or the server's own
pages look cross-origin.

`CORS_ORIGINS` is comma-separated; an entry matches on exact scheme, host and port (custom schemes work,
there are no subdomain patterns). Listed origins get CORS headers, without credentials. Startup warns
about, but doesn't fail on, `*` (ignored), an entry with no scheme (allowed on `http` and `https`), and an
entry with a path or that isn't an origin (never matches).

### Access token

With `API_TOKEN` set, `server/token.ts` requires `Authorization: Bearer <token>` on `/api`. A request with no
token or a wrong one gets a 401 and is not run. It is checked after the origin, which still applies, and
`OPTIONS` needs none, so preflights work. Paths outside `/api`, including `/openapi`, are not covered. This
is not user authentication, and it doesn't protect the database file. Surrounding spaces are ignored, and an
empty value counts as unset.

### Where the client finds the API

The client calls the API at the first of these that is set and not empty:

1. `window.PROSPECTOR_API_URL`, read at runtime. Whatever hosts the page sets it before the client bundle
   loads.
2. `BUN_PUBLIC_API_URL`, compiled into the client when it is bundled: set it for `bun run build` (`dist/`),
   or in the server's environment for `bun dev`, which bundles the client itself. Changing
   it after a `bun run build` has no effect on `dist/`.
3. The page's origin.

An API on another origin must run with `SERVE_CLIENT=false` and list the page's origin in `CORS_ORIGINS`.

For an API with an access token, whatever hosts the page sets `window.PROSPECTOR_API_TOKEN` the same way,
and the client sends it with every call (`services/apiToken.ts`). Without it, no `Authorization` header is
sent. There is no build variable for it, and the web client served by this server isn't given one, so setting
`API_TOKEN` there stops it working.

### Desktop development build

`bun run dev:desktop` runs Prospector in an [Electrobun](https://docs.electrobun.dev/electrobun/) window. The
web build doesn't use it: `electrobun` is a dev dependency holding only a bootstrap, which downloads the
toolchain into `~/.hutch` the first time it runs. Verified on Linux (WSL) only.

The CI workflow never runs it. Installers come from a separate one (see
[Desktop installers](#desktop-installers)).

- **Main process** (`desktop/main.ts`): sets the server's environment, calls `startServer` without a client or
  API docs, and opens a window on `views://main/index.html`, the client carried in the bundle.
- **Server settings** (`desktop/settings.ts`, replacing the shell's): `HOST=127.0.0.1`, `PORT=0` (any free
  port), `DB_PATH` in `userData`, `DB_BACKUP_DIR` in `userData/backups`, `CORS_ORIGINS=views://main`, and an `API_TOKEN` made new on each launch and
  held only in memory.
- **Page settings:** a preload sets `PROSPECTOR_API_URL`, `PROSPECTOR_API_TOKEN`, `PROSPECTOR_ROUTER` and
  `PROSPECTOR_VERSION` before the page's scripts run, and only on `views://main`, so another page in the window gets no token.
- **Data:** `userData` is `<OS data folder>/io.github.spudd1e.prospector/<channel>`, on Linux
  `~/.local/share/…/dev`. Changing the identifier or channel points the app at an empty folder. The
  migrations are copied into the bundle beside the main process. `localStorage` persists across launches.
- Electrobun's SDK isn't installed for the type check; `desktop/electrobun.d.ts` declares the part used.

### Closing the app

The window's close button and quitting (by menu, SIGINT or SIGTERM) are held until the page says nothing
would be lost. A forced kill can't be held. Verified on Linux (WSL) only.

- **Main process** (`desktop/closeGuard.ts`): vetoes `will-close` and `before-quit` and calls the page's
  `window.prospectorRequestClose`. The page answers through `window.PROSPECTOR_CLOSE_HOST`, set by the
  preload: `asked`, then `close` or `stay`. Without `asked` within 3 seconds, a native prompt offers to close
  anyway.
- **Page** (`CloseGuard`, `lib/unsavedWork.ts`): whatever holds changes registers itself. What auto-saves (the
  Nugget editor) is saved first. The page then answers `close`, or shows **Unsaved changes** (the Shaft,
  Vein, Nugget and Ingot dialogs, smelting and resmelting) or **Your changes can't be saved** (a save that
  fails or takes over 5 seconds), each with **Keep editing** and **Close anyway**. A new form with a Save
  button must call `useUnsavedWork`.
- **Then** `stopServer` (`server/start.ts`) stops the Trash sweep and the server, waiting up to 2 seconds for
  requests, and closes the database before the app quits.
- In a browser there is no host, so none of this runs; the editor and smelt page still use `beforeunload`.

### Desktop installers

`.github/workflows/desktop.yml`, started by hand (with a checkbox per platform, all ticked by default; a `plan` job builds the matrix from them)
or called by the release workflow, runs
`bun run build:installer` on a Windows x64, a Linux x64 and a macOS ARM64 runner (Electrobun can't build for
another OS). Each uploads one unsigned file, unarchived, named `prospector-<version>-<branch>-<commit>-<platform>`
(`prospector-<version>-<platform>` for a tag). Before packaging it fails if the client bundle holds a source map
or a credential-shaped string. How to install one is in the [README](../README.md#desktop-app).

**Releases:** pushing a tag `v<version>` runs `.github/workflows/release.yml`: it checks the tag matches
`package.json`, builds the three installers, writes `SHA256SUMS` and creates a GitHub Release (a tag with a `-`
is marked pre-release). The `publish` job downloads the artifacts without unpacking them (the Windows installer is a
zip whose setup exe needs its hidden `.installer` folder) and fails unless exactly the three expected files are
there. Only the `publish` job has `contents: write`. Both workflows' jobs run only when the
actor is the repository owner (`github.actor == github.repository_owner`), so a collaborator added later can't
build or publish. Outside contributors' pull requests only run `ci.yml`, with a read-only token; require approval
for them in the repository's Actions settings.

**Storage:** a full set of installers is about 133 MB, and a build takes about 2 minutes, so it is cheaper to
rebuild than to keep. Build artifacts expire after 3 days (1 day when called by the release workflow, since the
Release holds the permanent copy), and the Playwright report after 7, instead of the 90-day default. There is no
build cache: it would save little time against 2-minute builds.

- **Version:** `package.json`'s, bumped by hand. `desktop/build-client.ts` records it with the commit hash in
  `build-info.json`, and the Settings dialog shows them when the page has `PROSPECTOR_VERSION`.
- **Icon:** `desktop/icons/icon.svg`, a pickaxe, is the only artwork. `bun tools/icons.ts` renders it into
  the committed Linux `.png`, Windows `.ico` and macOS `.iconset`, and copies it to the browser tab icon
  (`src/client/logo.svg`). Seen in the Linux and Windows packages (macOS not checked). The Linux icon is 256px, as GTK drops a larger
  window icon, and `desktop/linuxIcon.ts` copies it to `bin/Resources/` at startup, where Electrobun 2.0.8
  looks for it. On Windows the setup file, Start menu and taskbar show the icon, but the window's title bar doesn't.
- **Channel:** `stable`. Its data folder is separate from the `dev` build's, and with the identifier it must
  not change.
- **Layout on Linux** (Windows and macOS not verified): the app is installed inside the data folder, as
  `…/stable/app`, beside the database, `backups/` and `WebKit/` (which holds `localStorage`). Installing over
  an older version replaces `app`; uninstalling the app only leaves the rest.

## Decisions

Durable decisions. Per-feature options and trade-offs live in the design doc's Decisions section; when an epic ships, add here any decision that outlives it.

| Decision | Rationale |
| --- | --- |
| **An API, not browser storage.** The original plan put IndexedDB/Dexie in the browser for the MVP, with an API later. | The API came first in practice: one source of truth and testable routes. The desktop app runs the same server. |
| **Elysia + Eden instead of bare `Bun.serve()`.** | Schema validation, OpenAPI generation and end-to-end typed client calls with no duplicated types. |
| **Repository pattern with swappable drivers.** | Keeps routes independent of the database. |
| **"Vein" is Level 2** (the plan said "Tunnel"). | Matches the code and API. The plan's "Vein Connections" backlinks panel is now the **Used in** flyover. |
| **Flat Veins** (the plan allowed recursive nesting). | Simpler model and routes for the MVP; nesting is in the post-MVP backlog. |
| **Database migrations with drizzle-kit**, generated from `schema.ts` and applied at startup. | One schema source; every install can upgrade itself. A schema change without a migration fails CI. ([PRSP-44 D1](design/PRSP-44-data-foundation.md#decisions)) |
| **Search runs on the server, on SQLite FTS5**, behind `SearchRepository`. | One index, kept current by the database; a client-side index would have to be rebuilt and could go stale. FTS5 matches from the start of a word. |
| **Smelt search (`GET /api/nuggets?q=`) stays a substring match**, not on the index. | It finds the middle of words, and the Vein page filter uses it. A trigram index that could do the same was about 48 MB on a 12.7 MB test database. |
| **Soft delete with a 30-day Trash.** | Deletes can be undone; every read must exclude trashed rows via `live(table)`. ([PRSP-44 D2](design/PRSP-44-data-foundation.md#decisions)) |
| **Domain code under `src/server/` and `src/types/`, not `src/core/`.** | The planned `src/core/` layer wasn't needed once storage moved server-side; shared types live in `src/types/`. |
