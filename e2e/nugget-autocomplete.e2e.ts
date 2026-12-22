import { test, expect } from "./support/fixtures";
import { uniqueTitle } from "./support/api";
import { routes } from "./support/routes";

// PRSP-183: autocomplete Nuggets after typing [[
test.describe("Nugget link suggestions", () => {
  test("lists live matches with where they live and inserts a link that opens the one picked", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: source } = hierarchy;
    const other = await api.createVein(shaft.id);
    const title = uniqueTitle("Target");
    await api.createNugget(vein.id, title);
    const target = await api.createNugget(other.id, title);
    await api.deleteNugget((await api.createNugget(vein.id, title)).id);

    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await markdownEditor.focus();
    await page.keyboard.type(`[[${title}`);

    await expect(markdownEditor.suggestions).toHaveCount(2);
    await markdownEditor.suggestions.filter({ hasText: `${shaft.title} › ${other.title}` }).click();

    const targetPath = routes.nugget(shaft.id, other.id, target.id);
    await expect.poll(() => markdownEditor.rawText()).toBe(`[${title}](${targetPath})`);
    // Off the link's line, so it renders.
    await page.keyboard.press("Enter");
    await linkPopover.link(title).click({ modifiers: ["ControlOrMeta"] });
    await expect(page).toHaveURL(targetPath);
    await expect(nuggetPage.heading).toHaveText(title);
  });

  test("Enter picks the highlighted suggestion", async ({ page, api, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget: source } = hierarchy;
    const target = await api.createNugget(vein.id);

    await page.clock.install();
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await markdownEditor.focus();
    await page.keyboard.type(`see [[${target.title}`);
    await expect(markdownEditor.suggestions).toHaveCount(1);
    // The list ignores keys for a moment after it opens, when Enter would type a new line.
    await page.clock.fastForward(500);
    await page.keyboard.press("Enter");

    await expect
      .poll(() => markdownEditor.rawText())
      .toBe(`see [${target.title}](${routes.nugget(shaft.id, vein.id, target.id)})`);
  });

  test("suggests nothing inside code", async ({ page, api, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const source = await api.createNugget(vein.id, "Source", "```\n\n```");
    const searched: string[] = [];
    page.on("request", (req) => {
      const q = new URL(req.url()).searchParams.get("q");
      if (q) searched.push(q);
    });

    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await markdownEditor.focus();
    await page.keyboard.press("ControlOrMeta+Home");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type(`[[${target.title}`);
    await expect.poll(() => markdownEditor.rawText()).toContain(`\`\`\`\n[[${target.title}`);

    // Outside the block the same typing does search, so the quiet above means something.
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("[[zz");
    await expect.poll(() => searched.length).toBeGreaterThan(0);

    expect(searched.every((q) => q.startsWith("z"))).toBe(true);
  });
});
