import { uniqueTitle, type Api } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-156: smelting by tag. Tags are shared across the e2e database, so each test makes its own.
const suffix = () => Math.random().toString(36).slice(2, 8);

async function seed(api: Api, count = 2) {
  const tag = `ore-${suffix()}`;
  const shaft = await api.createShaft();
  const vein = await api.createVein(shaft.id);
  const other = await api.createVein(shaft.id);
  const tagged = [];
  for (let i = 0; i < count; i++) {
    const where = i % 2 ? other : vein;
    tagged.push(await api.createNugget(where.id, uniqueTitle(`Tagged ${i}`), "", [tag]));
  }
  const plain = await api.createNugget(vein.id, uniqueTitle("Plain"));
  // Newest first, as the page lists and selects them.
  return { tag, shaft, vein, other, plain, tagged: tagged.reverse() };
}

test.describe("Smelt by tag", () => {
  test("Smelt these selects every match, editable, and Cancel returns to the tags", async ({
    page,
    api,
    tagsPage,
    smeltPage,
  }) => {
    // More than one batch, so some matches aren't loaded.
    const { tag, plain, tagged } = await seed(api, 21);
    await page.goto(routes.tags(tag));
    await tagsPage.smeltThese.click();
    await expect(page).toHaveURL(routes.smeltTags(tag));
    await expect(smeltPage.results).toHaveCount(20);
    await expect(smeltPage.chosen).toContainText(tagged.map((n) => n.title));
    await expect(smeltPage.titleInput).toHaveValue("");

    await smeltPage.cancel.click();
    await smeltPage.leaveDialog.getByRole("button", { name: "Leave" }).click();
    await expect(page).toHaveURL(routes.tags(tag));

    await tagsPage.smeltThese.click();
    await expect(smeltPage.chosen).toHaveCount(21);
    const [first, second] = [tagged[0]!, tagged[1]!];
    await smeltPage.pick(first.title).uncheck();
    // Clearing the filter keeps the selection, and anything else can be added.
    await smeltPage.removeTag(tag);
    await expect(smeltPage.chosen).toHaveCount(20);
    await smeltPage.search.fill(plain.title);
    await smeltPage.pick(plain.title).check();
    await smeltPage.moveUp(plain.title);
    await expect(smeltPage.chosen).toHaveCount(21);
    await expect(smeltPage.chosen.first()).toContainText(second.title);
    await expect(smeltPage.chosen.nth(19)).toContainText(plain.title);
  });

  test("the tag filter spans Veins, current one first, with Select all and Clear", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { tag, vein, tagged, plain } = await seed(api);
    // tagged[0] is in the other Vein and newer; tagged[1] is in this one.
    const [there, here] = [tagged[0]!, tagged[1]!];
    await page.goto(routes.smelt(vein.id));
    await smeltPage.pick(plain.title).check();

    // With only the Vein filter, Select all takes the Vein.
    await expect(smeltPage.selectAll).toHaveText("Select all 2");

    await smeltPage.addTag(tag);
    // The list closes on a pick, and opens again from the keyboard.
    await expect(smeltPage.tagOptions).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(smeltPage.tagOptions.first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(smeltPage.results).toHaveText([here.title, there.title]);
    await expect(smeltPage.selectAll).toHaveText("Select all 2");
    await smeltPage.pick(here.title).check();
    await smeltPage.selectAll.click();
    await expect(smeltPage.chosen).toContainText([plain.title, here.title, there.title]);
    await expect(smeltPage.chosen).toHaveCount(3);

    await page.reload();
    // The browser asks before a reload with picks; Playwright accepts it, so only the filter stays.
    await expect(smeltPage.results).toHaveText([here.title, there.title]);
    await smeltPage.selectAll.click();
    await expect(smeltPage.chosen).toHaveCount(2);
    await smeltPage.clearSelection.click();
    await expect(smeltPage.chosen).toHaveCount(0);
  });

  test("an Ingot smelted by tag doesn't change when another Nugget gets the tag", async ({
    page,
    api,
    tagsPage,
    smeltPage,
  }) => {
    const { tag, vein, tagged } = await seed(api);
    await page.goto(routes.tags(tag));
    await tagsPage.smeltThese.click();
    await expect(smeltPage.chosen).toHaveCount(2);
    await smeltPage.titleInput.fill(uniqueTitle("By tag"));
    await smeltPage.smeltButton.click();
    await expect(page).toHaveURL(/\/vault\/[^/]+$/);
    const sources = page.getByRole("main").getByRole("heading", { level: 2 });
    await expect(sources).toHaveText(tagged.map((n) => n.title));

    await api.createNugget(vein.id, uniqueTitle("Later"), "", [tag]);
    await page.reload();
    await expect(sources).toHaveText(tagged.map((n) => n.title));
  });

  test("the selection can't be changed while Select all is still fetching", async ({
    page,
    api,
    smeltPage,
  }) => {
    const { tag } = await seed(api);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/api\/nuggets\?.*all=true/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(routes.smeltTags(tag));
    await smeltPage.results.first().waitFor();
    await smeltPage.selectAll.click();
    await expect(smeltPage.picker).toHaveAttribute("inert", "");

    release();
    await expect(smeltPage.chosen).toHaveCount(2);
    await expect(smeltPage.picker).not.toHaveAttribute("inert", "");
  });

  test("Smelt these is hidden when only an Ingot matches", async ({ page, api, tagsPage }) => {
    const left = `left-${suffix()}`;
    const right = `right-${suffix()}`;
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    const a = await api.createNugget(vein.id, uniqueTitle("A"), "", [left]);
    const b = await api.createNugget(vein.id, uniqueTitle("B"), "", [right]);
    await api.createIngot([a.id, b.id]);

    await page.goto(routes.tags(left, right));
    await expect(tagsPage.ingots).toContainText("1 matching Ingot");
    await expect(tagsPage.smeltThese).toHaveCount(0);
  });
});
