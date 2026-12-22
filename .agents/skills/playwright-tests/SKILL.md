---
name: playwright-tests
description: Write or extend Playwright end-to-end tests in e2e/. Use when adding e2e coverage for a feature or issue, or when touching e2e/ support code. Explains where each kind of code belongs so the suite stays modular.
---

# Playwright E2E Tests

End-to-end tests live in `e2e/` and run against a dedicated server
(port 3100, database `e2e/.tmp/e2e.sqlite`, wiped on every run). They never
touch the dev server or `prospector.sqlite`.

```bash
bun run test:e2e              # headless
bun run test:e2e:ui           # interactive UI mode
bun run test:e2e e2e/breadcrumb.e2e.ts -g "shaft level"       # one test
```

Use `bun run test:e2e`, not `bunx playwright test`: on Linux it isolates the run from the machine's
network, whose changes otherwise fail tests at random. Tests must not rely on the internet.

First-time setup on a new machine: `bunx playwright install chromium`
(add `--with-deps` on fresh Linux/WSL for the system libraries; it needs sudo).

## Layout: where code goes

| What you're writing | Where it goes |
|---|---|
| Test cases for a feature | `e2e/<feature>.e2e.ts` (one file per feature or issue) |
| Selectors and actions for a UI component | `e2e/pages/<Component>.ts` (page object class) |
| Creating data through the API | `e2e/support/api.ts` (`createApi`) |
| Waiting on an API response | `e2e/support/api.ts` (`waitForApi`) |
| URL builders for client routes | `e2e/support/routes.ts` |
| Wiring page objects or seed data into tests | `e2e/support/fixtures.ts` |
| Runner settings (server, browsers, retries) | `playwright.config.ts` |

### Rules

1. **Specs hold only intent.** A `*.e2e.ts` file arranges data, acts, and
   asserts. It must not contain raw selectors (`page.locator(...)`,
   `getByRole(...)` on the page) or hardcoded URLs. If you need one, add
   it to the page object or `routes.ts` first.
2. **One page object per component**, named after the component file it
   covers (`BreadcrumbTracker.tsx` -> `e2e/pages/BreadcrumbTracker.ts`). Put
   locators in `readonly` fields and actions or compound assertions in
   methods (e.g. `expectTrail`). Reuse an existing page object before adding one.
3. **Expose page objects as fixtures.** Add each new page object to the
   `Fixtures` type and `base.extend` in `fixtures.ts`, then take it as a test
   argument: `async ({ breadcrumb }) => ...`. Don't `new` page objects in specs.
4. **Seed through the API, never the UI** (unless the UI flow is what's under
   test). Add a `createX` helper to `createApi` for any new entity. Reusable
   data shapes become fixtures (see `hierarchy`).
5. **Every test creates its own data.** Use `uniqueTitle()` (the helpers'
   default) so tests stay independent under `fullyParallel`. Never depend on
   data from another test or on what's already in the database.
6. **Always import from `./support/fixtures`**, not `@playwright/test`, so
   every spec gets the shared fixtures.
7. **Name spec files `*.e2e.ts`.** `bun test` would pick up `*.spec.ts` and
   `*.test.ts`, and unit tests stay next to the source as `*.test.ts`.
8. **Prefer accessible locators** (`getByRole`, `getByLabel`, `aria-current`)
   over CSS classes; Tailwind classes change often. If an element can't be
   located accessibly, add an `aria-label` to the component rather than a
   brittle selector.
9. **Use web-first assertions** (`await expect(locator).toHaveText(...)`)
   and never `page.waitForTimeout`.
10. **Beware states that look the same before and after loading.** If the UI
    shows the same thing while loading as after (e.g. the breadcrumb shows a
    raw id until the title arrives), a passing assertion proves nothing.
    Start `waitForApi(page, "/path")` before navigating, await it, then assert.

## Adding tests for a new feature

0. Decide the level first, using the Testing section of `AGENTS.md`. E2E is
   for user-visible behaviour across UI and API; edge cases of pure logic
   belong in a unit test beside the source, not here.
1. Read the issue's acceptance criteria (`gh issue view <n>`). Each
   user-visible criterion maps to at least one test; put the issue number in
   a comment at the top of the `describe`.
2. Check `e2e/pages/` and `e2e/support/` for what already exists.
3. Add any missing pieces in this order: API helper -> route builder -> page
   object -> fixture.
4. Write `e2e/<feature>.e2e.ts` using only fixtures, routes and page objects.
5. Run `bun run test:e2e` and `bun run typecheck`; both must pass.

## Skeleton

```ts
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// Issue #NN: <title>
test.describe("<Feature>", () => {
  test("<behaviour>", async ({ page, hierarchy, myComponent }) => {
    await page.goto(routes.shaft(hierarchy.shaft.id));
    await myComponent.doThing();
    await expect(myComponent.result).toHaveText("...");
  });
});
```

## Server-side notes

- The client reaches the API at `window.location.origin`
  (`src/client/services/index.ts`), which is how it ends up on the test port.
- The server reads `PORT` and `DB_PATH` (defaults 3000 / `prospector.sqlite`).
  Any new server-side config the tests need should follow that pattern: an
  optional env var with the dev value as the default, set in
  `webServer.env` in `playwright.config.ts`.
