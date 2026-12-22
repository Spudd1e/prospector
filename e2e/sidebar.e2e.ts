import type { Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-84: the sidebar tree. The tree lists every Shaft of the shared test database, so each test
// looks only at the rows with its own unique titles.
test.describe("Sidebar tree", () => {
  const item = (page: Page, title: string) =>
    page.getByRole("tree", { name: "Mine" }).getByRole("treeitem", { name: title, exact: true });
  // The chevron toggles a node without going to its page.
  const chevron = (page: Page, title: string) =>
    item(page, title).locator('[data-slot="tree-toggle"]');

  test("lists Shafts and expands to Veins and Nuggets on demand", async ({ page, hierarchy }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.home());

    await expect(item(page, shaft.title)).toHaveAttribute("aria-expanded", "false");
    await expect(item(page, vein.title)).toHaveCount(0);

    await chevron(page, shaft.title).click();
    await expect(item(page, shaft.title)).toHaveAttribute("aria-expanded", "true");
    await expect(item(page, vein.title)).toBeVisible();
    await expect(page).toHaveURL(routes.home()); // the chevron didn't navigate
    await expect(item(page, nugget.title)).toHaveCount(0);

    await chevron(page, vein.title).click();
    await expect(item(page, nugget.title)).toBeVisible();

    await chevron(page, shaft.title).click();
    await expect(item(page, vein.title)).toHaveCount(0);
  });

  test("clicking a row goes there, and the open page's row is highlighted", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.home());

    await item(page, shaft.title).click();
    await expect(page).toHaveURL(routes.shaft(shaft.id));
    await expect(item(page, shaft.title)).toHaveAttribute("aria-selected", "true");

    await item(page, vein.title).click();
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
    await expect(item(page, vein.title)).toHaveAttribute("aria-selected", "true");
    await expect(item(page, shaft.title)).toHaveAttribute("aria-selected", "false");

    await item(page, nugget.title).click();
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(item(page, nugget.title)).toHaveAttribute("aria-selected", "true");
    await expect(item(page, nugget.title)).toHaveAttribute("aria-current", "page");
  });

  test("opening a Nugget's URL directly expands the path to it and highlights it", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));

    await expect(item(page, shaft.title)).toHaveAttribute("aria-expanded", "true");
    await expect(item(page, vein.title)).toHaveAttribute("aria-expanded", "true");
    await expect(item(page, nugget.title)).toHaveAttribute("aria-selected", "true");
  });

  test("shows a new Vein, a renamed Nugget and a deleted Nugget without a reload", async ({
    page,
    hierarchy,
    veinList,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const freshVein = uniqueTitle("Fresh vein");
    const renamed = uniqueTitle("Renamed nugget");
    await page.goto(routes.shaft(shaft.id));
    await expect(item(page, vein.title)).toBeVisible();

    await veinList.newButton.click();
    await veinList.createTitleInput.fill(freshVein);
    await veinList.createDialog.getByRole("button", { name: "Create" }).click();
    await expect(item(page, freshVein)).toBeVisible();

    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(item(page, nugget.title)).toBeVisible();
    await nuggetPage.detailsButton.click();
    await nuggetPage.titleInput.fill(renamed);
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();
    await expect(item(page, renamed)).toBeVisible();
    await expect(item(page, nugget.title)).toHaveCount(0);

    await nuggetPage.detailsButton.click();
    await nuggetPage.dialog.getByRole("button", { name: "Delete" }).click();
    await nuggetPage.dialog.getByRole("button", { name: "Confirm delete" }).click();
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
    await expect(item(page, renamed)).toHaveCount(0);
  });

  test("a Nugget moved into a Vein that was loaded and then collapsed shows up there", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createVein(shaft.id);
    // Visit the other Vein so the tree loads (and caches) its Nuggets, then collapse it.
    await page.goto(routes.vein(shaft.id, other.id));
    await expect(item(page, other.title)).toHaveAttribute("aria-expanded", "true");
    await chevron(page, other.title).click();
    await expect(item(page, other.title)).toHaveAttribute("aria-expanded", "false");

    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    await nuggetPage.chooseVein(other.title);
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(routes.nugget(shaft.id, other.id, nugget.id));
    await expect(item(page, other.title)).toHaveAttribute("aria-expanded", "true");
    await expect(item(page, nugget.title)).toHaveAttribute("aria-selected", "true");
  });

  test("a level that failed to load can be retried by collapsing and expanding it", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    let failing = true;
    await page.route(
      (url) => url.pathname === `/api/veins/${vein.id}/nuggets`,
      (route) =>
        failing && route.request().method() === "GET"
          ? route.fulfill({ status: 500, json: { error: "boom" } })
          : route.fallback(),
    );
    await page.goto(routes.shaft(shaft.id));
    await chevron(page, vein.title).click();
    await expect(page.getByRole("tree", { name: "Mine" })).toContainText("Could not load");

    failing = false;
    await chevron(page, vein.title).click(); // collapse
    await chevron(page, vein.title).click(); // expand again: loads again
    await expect(item(page, nugget.title)).toBeVisible();
  });

  test("works from the keyboard: arrows move and expand, Enter opens", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    await page.goto(routes.home());

    await item(page, shaft.title).focus();
    await page.keyboard.press("ArrowRight"); // opens the Shaft
    await expect(item(page, shaft.title)).toHaveAttribute("aria-expanded", "true");
    await expect(item(page, vein.title)).toBeVisible();

    await page.keyboard.press("ArrowRight"); // into its first Vein (the only one)
    await expect(item(page, vein.title)).toBeFocused();

    await page.keyboard.press("ArrowLeft"); // back to the Shaft
    await expect(item(page, shaft.title)).toBeFocused();

    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter"); // opens the focused Vein's page
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
    await expect(item(page, vein.title)).toHaveAttribute("aria-selected", "true");
  });
});
