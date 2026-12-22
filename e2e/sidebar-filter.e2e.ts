import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-87: filter the sidebar by item type.
test.describe("Sidebar type filter", () => {
  test("shows each type and keeps the choice across reloads", async ({
    page,
    api,
    hierarchy,
    sidebar,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Filter ingot"));
    await page.goto(routes.home());
    await expect(sidebar.filter("All")).toHaveAttribute("aria-pressed", "true");
    await expect(sidebar.row(hierarchy.shaft.title)).toBeVisible();
    await expect(sidebar.ingot(ingot.title)).toBeVisible();

    await sidebar.filter("Nuggets").click();
    await expect(sidebar.row(hierarchy.shaft.title)).toBeVisible();
    await expect(sidebar.vault).toHaveCount(0);
    await expect(sidebar.newShaft).toBeVisible();
    await expect(sidebar.tagsLink).toBeVisible();
    await expect(sidebar.smeltLink).toBeVisible();

    await sidebar.filter("Ingots").click();
    await expect(sidebar.ingot(ingot.title)).toBeVisible();
    await expect(sidebar.tree).toHaveCount(0);
    await expect(sidebar.newShaft).toHaveCount(0);
    await expect(sidebar.tagsLink).toBeVisible();
    await expect(sidebar.smeltLink).toBeVisible();

    // Tags is neither type, so the filter stays.
    await sidebar.tagsLink.click();
    await expect(page).toHaveURL(routes.tags());
    await page.reload();
    await expect(sidebar.filter("Ingots")).toHaveAttribute("aria-pressed", "true");
    await expect(sidebar.ingot(ingot.title)).toBeVisible();
    await expect(sidebar.tree).toHaveCount(0);
  });

  test("opening a hidden item switches to All and highlights it", async ({
    page,
    api,
    hierarchy,
    sidebar,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const ingot = await api.createIngot([nugget.id], uniqueTitle("Hidden ingot"));

    await page.goto(routes.home());
    await sidebar.filter("Nuggets").click();
    await page.goto(routes.ingot(ingot.id));
    await expect(sidebar.filter("All")).toHaveAttribute("aria-pressed", "true");
    await expect(sidebar.ingot(ingot.title)).toHaveAttribute("aria-current", "page");

    // Chosen while the Ingot is open, so it is kept.
    await sidebar.filter("Nuggets").click();
    await expect(sidebar.filter("Nuggets")).toHaveAttribute("aria-pressed", "true");
    await expect(sidebar.vault).toHaveCount(0);

    await sidebar.filter("Ingots").click();
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(sidebar.filter("All")).toHaveAttribute("aria-pressed", "true");
    await expect(sidebar.row(nugget.title)).toHaveAttribute("aria-current", "page");

    // The automatic switch is saved too.
    await page.goto(routes.home());
    await expect(sidebar.filter("All")).toHaveAttribute("aria-pressed", "true");
  });

  test("keeps the expanded nodes when switching", async ({ page, hierarchy, sidebar }) => {
    await page.goto(routes.home());
    await sidebar.expand(hierarchy.shaft.title);
    await expect(sidebar.row(hierarchy.vein.title)).toBeVisible();

    await sidebar.filter("Ingots").click();
    await expect(sidebar.tree).toHaveCount(0);
    await sidebar.filter("All").click();
    await expect(sidebar.row(hierarchy.vein.title)).toBeVisible();
  });
});
