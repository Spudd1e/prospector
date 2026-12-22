import type { Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-184 and PRSP-141: where a Nugget is used, from its "Used in" button.
test.describe("Used in", () => {
  // Back to the Nugget by clicking it in the sidebar tree (its Shaft and Vein stay expanded), an
  // in-app navigation with no reload.
  const openNugget = (page: Page, title: string) =>
    page
      .getByRole("tree", { name: "Mine" })
      .getByRole("treeitem", { name: title, exact: true })
      .click();

  test("counts and lists the Nuggets linking here and the Ingots, and opens them", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    usedIn,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const to = (id: string) => routes.nugget(shaft.id, vein.id, id);
    const source = await api.createNugget(vein.id, undefined, `[a](${to(nugget.id)})`);
    const trashed = await api.createNugget(vein.id, undefined, `[a](${to(nugget.id)})`);
    await api.deleteNugget(trashed.id);
    const ingot = await api.createIngot([nugget.id]);

    await page.goto(to(nugget.id));
    await expect(usedIn.openButton).toHaveText("Used in 2");
    await usedIn.openButton.click();
    await expect(usedIn.linkedFrom).toHaveText([source.title]);
    await expect(usedIn.ingots).toHaveText([ingot.title]);

    await usedIn.link(source.title).click();
    await expect(page).toHaveURL(to(source.id));
    await expect(usedIn.flyover).toBeHidden();
    await expect(nuggetPage.heading).toHaveText(source.title);
    await expect(usedIn.openButton).toHaveText("Used in 0");

    await page.goto(to(nugget.id));
    await usedIn.openButton.click();
    await usedIn.link(ingot.title).click();
    await expect(page).toHaveURL(routes.ingot(ingot.id));
  });

  test("shows an empty state, and doesn't count a link to itself", async ({
    page,
    api,
    hierarchy,
    usedIn,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const path = routes.nugget(shaft.id, vein.id, nugget.id);
    const self = await api.createNugget(vein.id);
    const selfPath = routes.nugget(shaft.id, vein.id, self.id);
    await api.setContent(self.id, `[me](${selfPath})`);

    for (const url of [path, selfPath]) {
      await page.goto(url);
      await expect(usedIn.openButton).toHaveText("Used in 0");
      await usedIn.openButton.click();
      await expect(usedIn.empty).toBeVisible();
    }
  });

  test("the count follows a resmelt and a deleted Ingot, without a reload", async ({
    page,
    api,
    hierarchy,
    usedIn,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createNugget(vein.id, uniqueTitle("Other"), "x");
    const keep = await api.createIngot([nugget.id, other.id], uniqueTitle("Keep"));
    const resmelted = await api.createIngot([nugget.id, other.id], uniqueTitle("Resmelted"));
    const doomed = await api.createIngot([nugget.id], uniqueTitle("Doomed"));
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(usedIn.openButton).toHaveText("Used in 3");

    // Resmelt one Ingot without the Nugget, then come back to the Nugget in the app.
    await usedIn.openButton.click();
    await usedIn.link(resmelted.title).click();
    await page.getByRole("button", { name: "Resmelt" }).click();
    await page.getByRole("button", { name: `Remove ${nugget.title}` }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
      other.title,
    ]);
    await openNugget(page, nugget.title);
    await expect(usedIn.openButton).toHaveText("Used in 2");

    // Delete another through the API; the next view of the Nugget drops it.
    await api.deleteIngot(doomed.id);
    await usedIn.openButton.click();
    await usedIn.link(keep.title).click();
    await expect(page).toHaveURL(routes.ingot(keep.id));
    await openNugget(page, nugget.title);
    await expect(usedIn.openButton).toHaveText("Used in 1");
    await usedIn.openButton.click();
    await expect(usedIn.ingots).toHaveText([keep.title]);
  });

  for (const part of ["links", "ingots"]) {
    test(`a failed read of the ${part} says so and can be retried`, async ({ page, hierarchy, usedIn }) => {
      const { shaft, vein, nugget } = hierarchy;
      const url = `**/api/nuggets/${nugget.id}/${part}`;
      await page.route(url, (route) => route.fulfill({ status: 500 }));
      await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));

      await usedIn.openButton.click();
      await expect(usedIn.error).toContainText("could not be loaded");
      await page.unroute(url);
      await usedIn.retryButton.click();

      await expect(usedIn.empty).toBeVisible();
    });
  }
});
