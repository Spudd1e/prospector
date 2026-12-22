import { uniqueTitle, type Api } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-155 (replaces PRSP-139's dialog): the smelt page, for Nuggets from any Vein.
test.describe("Smelt page", () => {
  async function seed(api: Api) {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    const other = await api.createVein(shaft.id);
    const a = await api.createNugget(vein.id, uniqueTitle("Alpha"), "alpha text");
    const b = await api.createNugget(vein.id, uniqueTitle("Beta"), "beta text");
    const c = await api.createNugget(vein.id, uniqueTitle("Gamma"), "gamma text");
    return { shaft, vein, other, a, b, c };
  }

  test("smelts the picks from a Vein, reordered and described, into an Ingot", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { shaft, vein, a, b, c } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await smeltPage.selectToggle.click();
    // Picked in this order: Gamma, Alpha, Beta.
    for (const n of [c, a, b]) await smeltPage.pick(n.title).check();
    await smeltPage.veinSmeltButton.click();

    await expect(page).toHaveURL(routes.smelt(vein.id));
    await expect(smeltPage.chosen).toContainText([c.title, a.title, b.title]);
    await smeltPage.moveUp(a.title);
    await smeltPage.remove(b.title);
    await expect(smeltPage.chosen).toContainText([a.title, c.title]);
    await expect(smeltPage.pick(b.title)).not.toBeChecked();

    await expect(smeltPage.smeltButton).toBeDisabled();
    const name = uniqueTitle("Smelted");
    await smeltPage.titleInput.fill(name);
    await smeltPage.descriptionInput.fill("What it is for");
    await smeltPage.smeltButton.click();

    await expect(page).toHaveURL(/\/vault\/[^/]+$/);
    await expect(smeltPage.heading).toHaveText(name);
    await expect(page.getByRole("main")).toContainText("What it is for");
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
      a.title,
      c.title,
    ]);
  });

  test("from a Vein it lists that Vein, then searches everywhere with it first", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { shaft, vein, other, a } = await seed(api);
    const word = uniqueTitle("needle").replace(" ", "-");
    const here = await api.createNugget(vein.id, uniqueTitle("Here"), `deep ${word}`);
    // Newer than `here`, so only the Vein rule can put it second.
    const there = await api.createNugget(other.id, uniqueTitle("There"), word);
    const gone = await api.createNugget(other.id, uniqueTitle("Gone"), word);
    await api.deleteNugget(gone.id);

    await page.goto(routes.vein(shaft.id, vein.id));
    // The Smelt button works with nothing picked.
    await smeltPage.veinSmeltButton.click();
    await expect(page).toHaveURL(routes.smelt(vein.id));
    await expect(smeltPage.results).toHaveCount(4);
    await expect(smeltPage.card(there.title)).toHaveCount(0);
    await smeltPage.pick(a.title).check();

    await smeltPage.search.fill(word);
    await expect(smeltPage.results).toHaveText([here.title, there.title]);
    await expect(smeltPage.card(there.title)).toContainText(`${shaft.title} › ${other.title}`);
    // The earlier pick survives the search, and its Smelt button needs a title as well.
    await smeltPage.pick(there.title).check();
    await expect(smeltPage.chosen).toContainText([a.title, there.title]);
    await expect(smeltPage.smeltButton).toBeDisabled();
  });

  test("Load more adds the rest and keeps the picks", async ({ page, api, smeltPage }) => {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    for (let i = 1; i <= 21; i++) await api.createNugget(vein.id, uniqueTitle(`Many ${i}`));
    await page.goto(routes.smelt(vein.id));
    await expect(smeltPage.results).toHaveCount(20);
    const first = (await smeltPage.results.first().textContent())!;
    await smeltPage.pick(first).check();

    await smeltPage.loadMore.click();
    await expect(smeltPage.results).toHaveCount(21);
    await expect(smeltPage.loadMore).toBeHidden();
    await expect(smeltPage.pick(first)).toBeChecked();
  });

  test("opens from the Vault and the sidebar, listing every Vein", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { a } = await seed(api);
    await page.goto(routes.vault());
    await smeltPage.mainLink.first().click();
    await expect(page).toHaveURL(routes.smelt());
    await expect(smeltPage.removeVeinFilter).toHaveCount(0);

    await page.goto(routes.home());
    await smeltPage.sidebarLink.click();
    await expect(page).toHaveURL(routes.smelt());
    await smeltPage.search.fill(a.title);
    await expect(smeltPage.results).toHaveText([a.title]);
  });

  test("leaving with picks or text asks first; with neither it doesn't", async ({
    page,
    api,
    smeltPage,
    breadcrumb,
  }) => {
    const { shaft, vein, a } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await smeltPage.veinSmeltButton.click();
    await smeltPage.pick(a.title).check();

    // The browser's Back button.
    await page.goBack();
    await smeltPage.leaveDialog.getByRole("button", { name: "Stay" }).click();
    await expect(page).toHaveURL(routes.smelt(vein.id));
    await expect(smeltPage.chosen).toContainText([a.title]);

    // A link elsewhere in the app.
    await page.getByRole("link", { name: "Prospector" }).click();
    await smeltPage.leaveDialog.getByRole("button", { name: "Leave" }).click();
    await expect(page).toHaveURL(routes.home());

    await smeltPage.sidebarLink.click();
    await expect(smeltPage.search).toBeVisible();
    await page.getByRole("link", { name: "Prospector" }).click();
    await expect(page).toHaveURL(routes.home());
    await expect(smeltPage.leaveDialog).toBeHidden();
  });

  test("typed text alone also warns, and Cancel returns to where it was opened", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { shaft, vein } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await smeltPage.veinSmeltButton.click();
    await smeltPage.cancel.click();
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));

    await smeltPage.veinSmeltButton.click();
    await smeltPage.titleInput.fill("Half typed");
    await smeltPage.cancel.click();
    await smeltPage.leaveDialog.getByRole("button", { name: "Leave" }).click();
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));

    await smeltPage.sidebarLink.click();
    await smeltPage.cancel.click();
    await expect(page).toHaveURL(routes.vault());
  });

  test("the Vein filter can be removed, by its chip or the sidebar link, keeping picks", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { vein, other, a } = await seed(api);
    const there = await api.createNugget(other.id, uniqueTitle("There"));
    for (const remove of [() => smeltPage.removeVeinFilter, () => smeltPage.sidebarLink]) {
      await page.goto(routes.smelt(vein.id));
      await smeltPage.pick(a.title).check();
      await expect(smeltPage.card(there.title)).toHaveCount(0);

      await remove().click();
      await expect(page).toHaveURL(routes.smelt());
      await expect(smeltPage.removeVeinFilter).toHaveCount(0);
      await expect(smeltPage.chosen).toContainText([a.title]);
      // Leave the unsaved page before the next round loads it afresh.
      await smeltPage.remove(a.title);
    }
  });

  test("turning Select off clears the selection and the cards open again", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { shaft, vein, a } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await smeltPage.selectToggle.click();
    await smeltPage.pick(a.title).check();
    // Clicking the card itself toggles it, instead of opening it.
    await page.getByRole("article").filter({ hasText: a.title }).click();
    await expect(smeltPage.pick(a.title)).not.toBeChecked();
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));

    await smeltPage.selectToggle.click();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await smeltPage.selectToggle.click();
    await expect(smeltPage.pick(a.title)).not.toBeChecked();
  });
});
