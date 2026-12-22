import type { Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-140: resmelt an Ingot: reorder, add and remove sources.
test.describe("Resmelt", () => {
  async function seed(api: import("./support/api").Api) {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    const a = await api.createNugget(vein.id, uniqueTitle("Alpha"), "alpha text", ["x"]);
    const b = await api.createNugget(vein.id, uniqueTitle("Beta"), "beta text", ["y"]);
    const c = await api.createNugget(vein.id, uniqueTitle("Gamma"), "gamma text", ["z"]);
    const ingot = await api.createIngot([a.id, b.id, c.id], uniqueTitle("Docs"));
    return { shaft, vein, a, b, c, ingot };
  }
  const sectionTitles = (page: Page) =>
    page.getByRole("main").getByRole("region").getByRole("heading", { level: 2 });
  const rows = (page: Page) =>
    page.getByRole("list", { name: "Sources in order" }).getByRole("listitem");
  const resmelt = (page: Page) => page.getByRole("button", { name: "Resmelt" });
  const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });

  test("reorders the sources and the new order persists", async ({ page, api }) => {
    const { a, b, c, ingot } = await seed(api);
    await page.goto(routes.ingot(ingot.id));
    await expect(sectionTitles(page)).toHaveText([a.title, b.title, c.title]);

    await resmelt(page).click();
    await expect(rows(page)).toHaveCount(3);
    await page.getByRole("button", { name: `Move ${c.title} up` }).click();
    await page.getByRole("button", { name: `Move ${c.title} up` }).click();
    await expect(rows(page).nth(0)).toContainText(c.title);
    await save(page).click();

    await expect(sectionTitles(page)).toHaveText([c.title, a.title, b.title]);
    await page.reload();
    await expect(sectionTitles(page)).toHaveText([c.title, a.title, b.title]);
  });

  test("removes a source and adds Nuggets from another Vein; tags follow", async ({
    page,
    api,
  }) => {
    const { a, b, c, ingot } = await seed(api);
    const otherShaft = await api.createShaft();
    const otherVein = await api.createVein(otherShaft.id);
    const d = await api.createNugget(otherVein.id, uniqueTitle("Delta"), "delta text", ["w"]);
    await page.goto(routes.ingot(ingot.id));

    await resmelt(page).click();
    await page.getByRole("button", { name: `Remove ${b.title}` }).click();
    await page.getByRole("button", { name: "Add Nuggets" }).click();

    const picker = page.getByRole("dialog", { name: "Add Nuggets" });
    // Browse: Shaft, then Vein, then its Nuggets.
    await picker.getByRole("button", { name: otherShaft.title }).click();
    await picker.getByRole("button", { name: otherVein.title }).click();
    await picker.getByRole("checkbox", { name: d.title }).check();
    // The Nuggets the Ingot already has can't be picked again.
    await picker.getByRole("button", { name: otherShaft.title }).click(); // collapse
    await expect(picker.getByRole("status")).toHaveText("1 selected");
    await picker.getByRole("button", { name: /^Add/ }).click();

    await expect(rows(page)).toHaveCount(3);
    await save(page).click();

    await expect(sectionTitles(page)).toHaveText([a.title, c.title, d.title]);
    await expect(page.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
      "x",
      "z",
      "w",
    ]);
    await page.reload();
    await expect(sectionTitles(page)).toHaveText([a.title, c.title, d.title]);
  });

  test("the picker shows Nuggets already in the Ingot as taken", async ({ page, api }) => {
    const { shaft, vein, a, ingot } = await seed(api);
    await page.goto(routes.ingot(ingot.id));
    await resmelt(page).click();
    await page.getByRole("button", { name: "Add Nuggets" }).click();
    const picker = page.getByRole("dialog", { name: "Add Nuggets" });
    await picker.getByRole("button", { name: shaft.title }).click();
    await picker.getByRole("button", { name: vein.title }).click();
    await expect(picker.getByRole("checkbox", { name: a.title })).toBeDisabled();
    await expect(picker.getByRole("checkbox", { name: a.title })).toBeChecked();
  });

  test("Cancel leaves the Ingot as it was", async ({ page, api }) => {
    const { a, b, c, ingot } = await seed(api);
    await page.goto(routes.ingot(ingot.id));
    await resmelt(page).click();
    await page.getByRole("button", { name: `Remove ${a.title}` }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(sectionTitles(page)).toHaveText([a.title, b.title, c.title]);
    await expect(resmelt(page)).toBeVisible();
  });

  test("a deleted source can stay through a reorder, or be removed", async ({ page, api }) => {
    const { a, b, c, ingot } = await seed(api);
    await api.deleteNugget(b.id);
    await page.goto(routes.ingot(ingot.id));
    await expect(page.getByText("Nugget deleted")).toBeVisible();

    // Reordering around it keeps the placeholder (it can return on restore).
    await resmelt(page).click();
    await expect(rows(page)).toHaveCount(3);
    await page.getByRole("button", { name: `Move ${c.title} up` }).click();
    await save(page).click();
    await expect(sectionTitles(page)).toHaveText([a.title, c.title]);
    await expect(page.getByText("Nugget deleted")).toBeVisible();

    // Removing it drops it for good.
    await resmelt(page).click();
    await page.getByRole("button", { name: /^Remove deleted Nugget/ }).click();
    await save(page).click();
    await expect(page.getByText("Nugget deleted")).toHaveCount(0);
    await expect(sectionTitles(page)).toHaveText([a.title, c.title]);
  });
});
