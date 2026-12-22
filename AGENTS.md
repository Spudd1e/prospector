# Agent guide

Read these before changing code:

- [docs/product.md](docs/product.md): what Prospector is, the Shaft → Vein → Nugget model and the Vault of Ingots, Smelting, MVP scope and roadmap.
- [docs/architecture.md](docs/architecture.md): stack, code layout, data model, API, storage abstraction and design decisions.

## Documentation rules

- `docs/architecture.md` describes `main` only. Update it in the same PR as any change to the API, data
  model, storage, config or a recorded decision. Never put plans in it.
- An epic's design (goal, design, decisions, rollout) is its GitHub issue body; only a large design goes in
  `docs/design/PRSP-<n>-<slug>.md`, linked from the epic. Read the epic before starting one of its stories;
  when the feature ships, move the as-built details into `architecture.md` and close the epic.
- Open architecture questions go in the design doc's Decisions section (or the epic's body when no doc
  exists yet). Don't build on an `Open` decision; ask instead.
Checks (same as CI's `check` job): `bash .claude/check.sh` (typecheck, test, build). CI then runs e2e in its
own `e2e` job.

## Testing

Write the cheapest test that would catch a real regression, and none when nothing would. Layout and
helpers: [docs/architecture.md#testing](docs/architecture.md#testing).

| What changed | Test with | Where |
| --- | --- | --- |
| Pure logic (parsing, mapping, validation, search/ranking) | Unit test (`bun test`) | `*.test.ts` beside the source |
| Repository or driver | Driver test on the in-memory DB | `src/server/db/drivers/sqlite/*.test.ts` |
| API route or contract | Route test | `src/server/routes/*.test.ts` |
| User-visible behaviour across UI and API | Playwright e2e | `e2e/<feature>.e2e.ts`; follow [.agents/skills/playwright-tests/SKILL.md](.agents/skills/playwright-tests/SKILL.md) |

- **Components:** don't test a component that only fetches and renders, or only displays props. If it has
  branching logic, extract that into a plain function and unit-test it (like `breadcrumbPath.ts`). No
  component rendering tests until a component has logic that can't be extracted (then see [PRSP-43](https://github.com/Spudd1e/prospector/issues/43) first).
- **No low-value tests:** don't assert class names or styling, static markup, framework behaviour, or that a
  mock was called. Skip tests for docs, config, pure styling and renames, and say so in the PR.
- **One behaviour, one level:** put edge cases at the lowest level that can reach them. E2E covers each
  user-visible acceptance criterion and UI-only behaviour (navigation, fallbacks), not every input
  permutation. Don't duplicate a case across levels.
- **Issues and bugs:** every user-visible acceptance criterion gets at least one e2e test. Every bug fix
  gets a test at the lowest level that reproduces it.
- **Tests must be able to fail:** make sure the assertion can't pass before the change or during a loading
  state (e.g. wait for the API response before asserting a fallback).
- **Run:** `bash .claude/check.sh` always; also `bun run test:e2e` when touching client code, routes or
  `e2e/`. CI runs it on every push to `main` and every PR that changes more than the allowlist in `tools/needs-e2e.sh` (docs, `tools/`, `*.md`, `*.test.ts`, `.gitattributes`, `LICENSE`, the migrations checksum file).

## Issues, branches and labels

This is part of my wider Claude workflow. The `/refine`, `/start`, `/breakdown`, `/pr` and `/preview` commands
mentioned below, and the scripts behind them (such as `gh-ctx.sh`, which reads issues and the Project's Status),
live in my personal `~/.claude` config and aren't in this repo. They work in every repo I use, so this project
only supplies the parts that are specific to it:

- `.claude/issue-tag`: the issue tag (`PRSP`), used by the commands and scripts to name issues and branches.
- `.claude/check.sh`: the project's checks, run by `/check` and before each commit.
- `.claude/preview.conf.sh`: how to install, start, health-check and seed this app for `/preview`.
- The top of `README.md`, which `/idea`, `/epic` and `/refine` read as the project summary when drafting or
  checking issues.
- The repo's GitHub labels (the issue types and the areas), which those commands use to label new issues.
- This file, which holds the project's rules for testing, documentation and issues.

- **Issue title:** `PRSP-<n> Summary of the task` (tag in `.claude/issue-tag`). No `[Area]` prefixes; use labels.
- **Branch:** `PRSP-<n>/<short-slug>`, one worktree per issue under `.claude/worktrees/`.
- **Status:** the Prospect Project's Status field is the approval flow: Backlog → Ready → In progress → In
  review → Done. Only I set Ready (`/refine`); `/start` and `/breakdown` refuse anything not Ready.
- **Labels:** every issue gets exactly one type (`story`, `bug`, `epic`, `documentation`) and at least one area.
  Areas and scopes are the repo's GitHub labels (`gh label list`); add a new area only when nothing fits.
