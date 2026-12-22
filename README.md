# Prospector

[![CI](https://github.com/Spudd1e/prospector/actions/workflows/ci.yml/badge.svg)](https://github.com/Spudd1e/prospector/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-v1.0-brightgreen)
[![Bun](https://img.shields.io/badge/runtime-Bun-f9f1e1?logo=bun&logoColor=black)](https://bun.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)](https://react.dev)
[![Playwright](https://img.shields.io/badge/e2e-Playwright-2ead33?logo=playwright&logoColor=white)](https://playwright.dev)

A hybrid note-taking and documentation engine. Capture atomic notes freely, then **smelt** them into
structured documents without losing where each idea came from.

Content lives in a three-level hierarchy: **Shaft** (domain) → **Vein** (sub-topic) → **Nugget** (atomic
Markdown note). Refined **Ingots** (read-only documents combining Nuggets) live apart from it in the **Vault**.

> **About this repository:** Prospector is a personal project, and my first agentic one. I built it largely
> with AI agents to learn how best to run orchestration and to build guard rails (checks, tests, a gated issue
> workflow) that make the output predictable, and how that integrates with GitHub: issues, a Project board,
> branches, pull requests and CI. The workflow files in the repo (see [AGENTS.md](AGENTS.md)) are part of that.
>
> This is a fresh start of the Prospector MVP, published without its earlier git history. The project was
> developed in a private repository first. Its issues were copied here with their original numbers (labelled
> `archive`), so references such as `PRSP-31` in the code, tests and docs still resolve to the same ticket.
> Pull requests were not copied: each PR number is a closed placeholder issue that keeps only the PR's title.
> Numbers up to `PRSP-263` are that archived private tracker (hide it with `-label:archive`); from `PRSP-264` on,
> issues and pull requests are this repository's own.

## Status

Prospector is at **v1.0**, a desktop app for one user, and under active development.

| Area | State |
| --- | --- |
| Data layer (SQLite via Drizzle, migrations at startup) | Working |
| REST API for Shafts, Veins, Nuggets and Ingots (OpenAPI, typed Eden client) | Working: full CRUD, soft delete, Trash (list, restore, purge, retention) |
| Managing the mine in the UI | Shafts, Veins and Nuggets can be created, renamed, moved and deleted; the Trash (a flyover from the header) lists what was deleted, restores it or deletes it for good |
| Navigation | Breadcrumbs, the Nugget detail view and a resizable, collapsible tree sidebar that creates, renames, moves (also by drag and drop) and deletes, and filters by Nuggets or Ingots |
| Markdown editor | Working: CodeMirror live preview, auto-save, formatting chip and link popover; tables and images planned (PRSP-69) |
| Links between Nuggets | Working: Markdown links to Nugget pages with `[[` autocomplete, links to headings (`#heading`), broken links marked, and a Used in panel of the Nuggets and Ingots that use each one |
| Full-text search | Working: Shafts, Veins, Nuggets and Ingots, from a quick-jump modal (⌘K / Ctrl+K or the header's search box) |
| Smelting (Vault and Ingots, attribution) | Working: smelt Nuggets into an Ingot, read its sources together, resmelt to reorder, add or remove them, and see each Nugget's Ingots under Used in; heading-block sources after the MVP (PRSP-142) |
| Desktop app | Unsigned installers for Windows, Linux and macOS, published on the Releases page; hand-tested on Windows; Linux and macOS are not fully hand-tested yet |

See the [roadmap](docs/product.md#roadmap) and the [open issues](https://github.com/Spudd1e/prospector/issues).

## Stack

Bun, Elysia, Drizzle + SQLite, React 19, react-router, Tailwind CSS 4 and shadcn/ui. The client calls the
API through Eden Treaty, so requests are typed end to end. Details in [docs/architecture.md](docs/architecture.md).

## Quick start

Prospector is a desktop app (see [Desktop app](#desktop-app)). The web build described here is for development
and testing. By default it listens on every network address with no access token, so don't expose it or keep
notes you care about in it.

Requires [Bun](https://bun.com).

```bash
bun install
bun dev          # dev server with hot reload on http://localhost:3000
```

| Command | Does |
| --- | --- |
| `bun test` | Unit, driver and route tests |
| `bun run seed` | Fill a running dev server with demo data (see below) |
| `bun run test:e2e` | Playwright end-to-end suite |
| `bun run typecheck` | Type check |
| `bun run build` | Production client bundle into `dist/` |
| `bun run db:generate` | Generate a migration after changing `schema.ts` |
| `bun run db:check` | Fail if `schema.ts` has changes with no migration |
| `bun run dev:desktop` | Desktop development build ([Electrobun](docs/architecture.md#desktop-development-build); tried on Linux/WSL only) |
| `bun run build:installer` | Installer for this platform, into `desktop/artifacts/` (see [Desktop app](#desktop-app)) |
| `bash .claude/check.sh` | Typecheck, migrations check, test and build (same as CI's `check` job; CI runs e2e in a second job) |

Config via environment: `PORT` (default `3000`), `HOST` (default every address), `DB_DRIVER` (default `sqlite`), `DB_PATH` (default
`prospector.sqlite`), `DB_BACKUP_DIR` (default unset; see
[backups](docs/architecture.md#migrations)), `TRASH_RETENTION_DAYS` (default `30`), `SERVE_CLIENT` (default `true`; `false` runs
the API only), `CORS_ORIGINS` (used only with `SERVE_CLIENT=false`; see
[who may call the API](docs/architecture.md#who-may-call-the-api)), `API_TOKEN` (default unset; see
[access token](docs/architecture.md#access-token)).

The desktop build needs, on Ubuntu, `sudo apt install libgtk-3-0 libwebkit2gtk-4.1-0
libayatana-appindicator3-1 librsvg2-2`. Its first run downloads about 200 MB into `~/.hutch`.

## Desktop app

Download the installers from the [latest release](https://github.com/Spudd1e/prospector/releases/latest) (with a
`SHA256SUMS` file). They are unsigned and there is no auto-update. To build your own, run the **Desktop** workflow (Actions,
**Run workflow**, then tick the platforms to build); each file in the run's artifacts is named
`prospector-<version>-<branch>-<commit>-<platform>`; a release drops the branch and commit. **Settings** shows the installed version and commit.
Hand-tested on Windows. Linux (tried once under WSL) and macOS (installed once) are not fully hand-tested yet; please report problems.

| Platform | File | To install |
| --- | --- | --- |
| Windows x64 | `…-windows-x64-Setup.zip` | Unzip everything, then run the setup `.exe` |
| Linux x64 | `…-linux-x64-Setup.tar.gz` | `tar -xzf <file>`, then `./installer` |
| macOS ARM64 | `…-macos-arm64.dmg` | Open the `.dmg` and copy Prospector to Applications |

On Linux, install the libraries above first. If the desktop icon opens as text, right-click it and choose
**Allow Launching**.

**Unsigned-app warnings**

- **Windows:** if SmartScreen blocks the setup, choose **More info**, then **Run anyway**.
- **macOS:** Gatekeeper blocks the downloaded app, or calls it damaged. After copying it to Applications, run
  `xattr -cr /Applications/Prospector.app` in Terminal, then open it. Repeat after installing each new download.
- **Linux:** none.

**Closing:** Prospector saves your latest edits first. If something hasn't been saved, or saving fails, it asks
before closing. A forced kill (for example ending the process in Task Manager) skips this.

**Updating:** quit Prospector, then install the newer download the same way. It replaces the app and keeps your
data and theme. If the new version changes the database, the app [backs it up](docs/architecture.md#migrations)
first.

**Uninstalling:** on Windows use Installed apps; on Linux and macOS run `uninstall` in the data folder. Choose
**App** to keep your data, so that installing again finds it; **App and Data** deletes it. On macOS, move any
Prospector left in Applications to the Trash.

The data folder holds the database and its backups:

- Windows: `%LOCALAPPDATA%\io.github.spudd1e.prospector\stable`
- Linux: `~/.local/share/io.github.spudd1e.prospector/stable`
- macOS: `~/Library/Application Support/io.github.spudd1e.prospector/stable`

### Demo data

For local demos only (tests seed their own data). With `bun dev` running, in a second terminal:

```bash
bun run seed     # set BASE_URL if the server is not on http://localhost:3000
```

It creates sample Shafts, Veins and Nuggets through the API. Running it again adds another copy; delete
`prospector.sqlite` to start clean.

## Documentation

- [Product](docs/product.md): the model, Smelting, MVP scope and roadmap
- [Architecture](docs/architecture.md): how `main` is built
- [Design docs](docs/design/): the design and decisions behind larger features
- [AGENTS.md](AGENTS.md): guide for AI agents working in the repo (testing, issues, branches)
- [SECURITY.md](SECURITY.md)

## License

[MIT](LICENSE)
