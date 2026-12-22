import type { Page } from "@playwright/test";
import type { Api } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-113: a Vein's page as Nugget cards with a filter and a sort.
test.describe("Vein overview", () => {
  // Each test gets its own Vein so the list holds exactly what it seeded.
  async function seed(api: Api) {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    return { shaft, vein };
  }

  const titles = (page: Page) =>
    page.getByRole("main").getByRole("heading", { level: 2 }).allTextContents();

  test("shows Nuggets as cards, most recently updated first, with snippet, tags and date", async ({
    page,
    api,
  }) => {
    const { shaft, vein } = await seed(api);
    await api.createNugget(vein.id, "Alpha note", "## Alpha\n\nfirst **body**", ["x", "y"]);
    await new Promise((r) => setTimeout(r, 10));
    await api.createNugget(vein.id, "Beta note", "second body");
    await page.goto(routes.vein(shaft.id, vein.id));

    await expect(page.getByRole("heading", { level: 1 })).toContainText(/\S/);
    await expect(page.getByRole("main")).toContainText("2 Nuggets");
    await expect.poll(() => titles(page)).toEqual(["Beta note", "Alpha note"]);

    const alpha = page.getByRole("article").filter({ hasText: "Alpha note" });
    await expect(alpha).toContainText("Alpha first body");
    await expect(alpha.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
      "x",
      "y",
    ]);
    // The date format follows the browser locale, so only the year is asserted.
    await expect(alpha).toContainText(new RegExp(`Updated .*${new Date().getFullYear()}`));
  });

  test("the filter narrows the cards as you type, and clearing it restores them", async ({
    page,
    api,
  }) => {
    const { shaft, vein } = await seed(api);
    await api.createNugget(vein.id, "Flux ratios", "charge two parts");
    await api.createNugget(vein.id, "Slag disposal", "cool it in the trough");
    await api.createNugget(vein.id, "Assay notes", "the zebra seam");
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect.poll(() => titles(page)).toHaveLength(3);

    const filter = page.getByRole("searchbox", { name: "Filter this Vein" });
    await filter.fill("slag");
    await expect.poll(() => titles(page)).toEqual(["Slag disposal"]);

    // The content is searched too, not only the title.
    await filter.fill("zebra");
    await expect.poll(() => titles(page)).toEqual(["Assay notes"]);

    await filter.fill("nothing like this");
    await expect(page.getByText("No nuggets match")).toBeVisible();

    await filter.clear();
    await expect.poll(() => titles(page)).toHaveLength(3);
  });

  test("the filter finds words past the preview, ignoring accents, as smelt search does", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { shaft, vein } = await seed(api);
    const filler = "ore ".repeat(100);
    await api.createNugget(vein.id, "Long note", `${filler}the café ledger`);
    await api.createNugget(vein.id, "Other note", "nothing here");
    await page.goto(routes.vein(shaft.id, vein.id));
    const filter = page.getByRole("searchbox", { name: "Filter this Vein" });

    await filter.fill("CAFE ledg");
    await expect.poll(() => titles(page)).toEqual(["Long note"]);

    await page.goto(routes.smelt(vein.id));
    await smeltPage.search.fill("CAFE ledg");
    await expect(smeltPage.results.filter({ hasText: "Long note" })).toHaveCount(1);
  });

  test("a filter that fails keeps the cards and can be tried again", async ({ page, api }) => {
    const { shaft, vein } = await seed(api);
    await api.createNugget(vein.id, "Flux ratios", "charge two parts");
    await api.createNugget(vein.id, "Slag disposal", "cool it in the trough");
    let fail = true;
    await page.route("**/api/nuggets?*", (route) => (fail ? route.abort() : route.continue()));
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect.poll(() => titles(page)).toHaveLength(2);

    await page.getByRole("searchbox", { name: "Filter this Vein" }).fill("slag");
    await expect(page.getByRole("alert")).toContainText("could not be filtered");
    expect(await titles(page)).toHaveLength(2);

    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => titles(page)).toEqual(["Slag disposal"]);
  });

  test("the sort changes the order and is kept after opening a card and after a reload", async ({
    page,
    api,
  }) => {
    const { shaft, vein } = await seed(api);
    await api.createNugget(vein.id, "Alpha", "first");
    await new Promise((r) => setTimeout(r, 10));
    await api.createNugget(vein.id, "Zeta", "second");
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect.poll(() => titles(page)).toEqual(["Zeta", "Alpha"]);

    await page.getByRole("combobox", { name: "Sort" }).click();
    await page.getByRole("option", { name: "Title" }).click();
    await expect.poll(() => titles(page)).toEqual(["Alpha", "Zeta"]);

    await page.getByRole("link", { name: "Zeta", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zeta");
    await page.goBack();
    await expect.poll(() => titles(page)).toEqual(["Alpha", "Zeta"]);

    await page.reload();
    await expect.poll(() => titles(page)).toEqual(["Alpha", "Zeta"]);
  });

  test("an unknown Vein shows a not-found message, not an endless loading state", async ({
    page,
    api,
  }) => {
    const { shaft } = await seed(api);
    await page.goto(routes.vein(shaft.id, "no-such-vein"));
    await expect(page.getByRole("alert")).toHaveText("Vein not found.");
  });

  test("titles and text that look like dates (daily notes) render and sort", async ({
    page,
    api,
  }) => {
    const { shaft, vein } = await seed(api);
    await api.createNugget(vein.id, "2026-12-07", "2026-12-08");
    await api.createNugget(vein.id, "2026-12-06", "daily note");
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect.poll(() => titles(page)).toHaveLength(2);

    await page.getByRole("combobox", { name: "Sort" }).click();
    await page.getByRole("option", { name: "Title" }).click();
    await expect.poll(() => titles(page)).toEqual(["2026-12-06", "2026-12-07"]);
    await expect(page.getByRole("article").filter({ hasText: "2026-12-07" })).toContainText(
      "2026-12-08",
    );
  });

  test("an empty Vein shows the empty state with a New nugget action", async ({
    page,
    api,
    nuggetList,
  }) => {
    const { shaft, vein } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect(nuggetList.empty).toBeVisible();
    await expect(nuggetList.newButton).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Filter this Vein" })).toHaveCount(0);
  });

  test("clicking anywhere on a card opens the Nugget", async ({ page, api }) => {
    const { shaft, vein } = await seed(api);
    const nugget = await api.createNugget(vein.id, "Open me", "some text to click on");
    await page.goto(routes.vein(shaft.id, vein.id));

    // The title link is stretched over the whole card, so the text under it is "covered" by
    // design: force the click to land at the text, as a mouse would.
    await page.getByText("some text to click on").click({ force: true });
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Open me");
  });
});
