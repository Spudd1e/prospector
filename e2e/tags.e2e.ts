import { uniqueTitle, type Api } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-154: the tag page. Tags are shared across the e2e database, so each test makes its own.
const suffix = () => Math.random().toString(36).slice(2, 8);

async function seed(api: Api) {
  const id = suffix();
  const red = `red-${id}`;
  const blue = `blue-${id}`;
  const shaft = await api.createShaft();
  const vein = await api.createVein(shaft.id);
  const other = await api.createVein(shaft.id);
  const both = await api.createNugget(vein.id, uniqueTitle("Both"), "", [red, blue]);
  const onlyRed = await api.createNugget(other.id, uniqueTitle("Red"), "", [red]);
  const onlyBlue = await api.createNugget(other.id, uniqueTitle("Blue"), "", [blue]);
  // Its tags are red and blue, though neither source has both.
  const ingot = await api.createIngot([onlyRed.id, onlyBlue.id], uniqueTitle("Mix"), "Two halves");
  return { id, red, blue, shaft, vein, other, both, onlyRed, onlyBlue, ingot };
}

test.describe("Tag page", () => {
  test("filters Nuggets and Ingots by every chosen tag, kept in the address", async ({
    page,
    api,
    tagsPage,
  }) => {
    const { id, red, blue, shaft, vein, both, onlyRed, ingot } = await seed(api);
    await page.goto(routes.home());
    await tagsPage.sidebarLink.click();
    await expect(tagsPage.prompt).toBeVisible();

    await tagsPage.input.fill(`missing-${id}`);
    await expect(tagsPage.main.getByText("No tag matches.")).toBeVisible();

    await tagsPage.input.fill(id);
    // Only tags in use: no Create option.
    await expect(tagsPage.options).toHaveText([blue, red]);
    await tagsPage.options.filter({ hasText: red }).click();
    await expect(tagsPage.nuggets).toContainText("2 matching Nuggets");
    await expect(tagsPage.titles(tagsPage.nuggets)).toHaveText([onlyRed.title, both.title]);

    await tagsPage.input.fill(blue);
    await page.keyboard.press("Enter");
    await expect(tagsPage.titles(tagsPage.nuggets)).toHaveText([both.title]);
    await expect(tagsPage.nuggets).toContainText(`${shaft.title} › ${vein.title}`);
    await expect(tagsPage.titles(tagsPage.ingots)).toHaveText([ingot.title]);
    await expect(tagsPage.ingots).toContainText("1 matching Ingot");
    await expect(tagsPage.ingots).toContainText("Two halves");
    await expect(tagsPage.ingots).toContainText("2 sources");
    await expect(page).toHaveURL(routes.tags(red, blue));

    await page.reload();
    await expect(tagsPage.titles(tagsPage.nuggets)).toHaveText([both.title]);
    await tagsPage.titles(tagsPage.nuggets).getByRole("link").click();
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, both.id));
    await page.goBack();
    await expect(page).toHaveURL(routes.tags(red, blue));

    await tagsPage.remove(blue);
    await expect(tagsPage.titles(tagsPage.nuggets)).toHaveText([onlyRed.title, both.title]);
  });

  test("hides an empty section and says when nothing matches", async ({ page, api, tagsPage }) => {
    const { red } = await seed(api);
    const lone = `lone-${suffix()}`;
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    await api.createNugget(vein.id, uniqueTitle("Lone"), "", [lone]);

    await page.goto(routes.tags(lone));
    await expect(tagsPage.nuggets).toContainText("1 matching Nugget");
    await expect(tagsPage.ingots).toHaveCount(0);

    await page.goto(routes.tags(lone, red));
    await expect(tagsPage.nothing).toBeVisible();
    await expect(tagsPage.nuggets).toHaveCount(0);
  });

  test("chips on cards and pages lead here, and add to the choice once here", async ({
    page,
    api,
    tagsPage,
  }) => {
    const { red, blue, shaft, vein, both, ingot } = await seed(api);
    const starts = [
      routes.vein(shaft.id, vein.id),
      routes.nugget(shaft.id, vein.id, both.id),
      routes.ingot(ingot.id),
    ];
    for (const start of starts) {
      await page.goto(start);
      await tagsPage.chip(red).first().click();
      await expect(page).toHaveURL(routes.tags(red));
    }
    await page.goto(routes.vault());
    await tagsPage.chip(red, page.getByRole("article").filter({ hasText: ingot.title })).click();
    await expect(page).toHaveURL(routes.tags(red));

    await tagsPage.chip(blue, tagsPage.nuggets).click();
    await expect(page).toHaveURL(routes.tags(red, blue));
  });

  test("chips are plain text where leaving would lose picks", async ({
    page,
    api,
    tagsPage,
    smeltPage,
  }) => {
    const { red, shaft, vein, both, ingot } = await seed(api);
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect(tagsPage.chip(red)).toHaveCount(1);
    await smeltPage.selectToggle.click();
    await expect(tagsPage.main.getByText(red)).toBeVisible();
    await expect(tagsPage.chip(red)).toHaveCount(0);

    await page.goto(routes.smelt(vein.id));
    await expect(smeltPage.card(both.title)).toContainText(red);
    await expect(tagsPage.chip(red)).toHaveCount(0);

    await page.goto(routes.ingot(ingot.id));
    await expect(tagsPage.chip(red).first()).toBeVisible();
    await tagsPage.main.getByRole("button", { name: "Resmelt" }).click();
    await expect(tagsPage.main.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(tagsPage.main.getByRole("list", { name: "Tags" }).getByRole("link")).toHaveCount(0);
  });

  test("Nuggets and Ingots each load 20 at a time", async ({ page, api, tagsPage }) => {
    const tag = `many-${suffix()}`;
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    const ids: string[] = [];
    for (let i = 0; i < 21; i++) {
      ids.push((await api.createNugget(vein.id, uniqueTitle(`Many ${i}`), "", [tag])).id);
    }
    for (let i = 0; i < 21; i++) await api.createIngot([ids[0]!], uniqueTitle(`Pile ${i}`));

    await page.goto(routes.tags(tag));
    for (const [kind, section] of [
      ["Ingots", tagsPage.ingots],
      ["Nuggets", tagsPage.nuggets],
    ] as const) {
      await expect(tagsPage.titles(section)).toHaveCount(20);
      await expect(section).toContainText(`21 matching ${kind}`);
      await tagsPage.loadMore(kind).click();
      await expect(tagsPage.titles(section)).toHaveCount(21);
      await expect(tagsPage.loadMore(kind)).toHaveCount(0);
    }
  });
});
