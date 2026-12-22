import { test, expect } from "./support/fixtures";
import { uniqueTitle } from "./support/api";
import { routes } from "./support/routes";

// PRSP-179: links to a heading
const filler = Array.from({ length: 80 }, (_, i) => `Paragraph ${i}`).join("\n\n");
const LONG = `${filler}\n\n## Rate limits\n\n${filler}`;

test.describe("Link to a heading", () => {
  test("opens the linked Nugget at the heading", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein } = hierarchy;
    const target = await api.createNugget(vein.id, uniqueTitle("Target"), LONG);
    const targetPath = `${routes.nugget(shaft.id, vein.id, target.id)}#rate-limits`;
    const source = await api.createNugget(vein.id, "Source", `[named](${targetPath})`);

    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await linkPopover.link("named").click({ modifiers: ["ControlOrMeta"] });

    await expect(nuggetPage.heading).toHaveText(target.title);
    await expect(page).toHaveURL(targetPath);
    await expect(markdownEditor.headingLine("Rate limits")).toBeInViewport();
    await expect(nuggetPage.heading).not.toBeInViewport();
  });

  test("a heading that is gone leaves the Nugget at the top", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein } = hierarchy;
    const target = await api.createNugget(vein.id, uniqueTitle("Target"), LONG);

    await page.goto(`${routes.nugget(shaft.id, vein.id, target.id)}#renamed`);

    await expect(nuggetPage.heading).toBeInViewport();
  });

  test("`[[#` links to a heading of the same Nugget, and following it scrolls there", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, uniqueTitle("Own"), `\n\n${LONG}`);
    const path = routes.nugget(shaft.id, vein.id, nugget.id);

    await page.goto(path);
    // The first line is empty.
    await markdownEditor.input.click({ position: { x: 1, y: 1 } });
    await page.keyboard.type("[[#rate");
    await markdownEditor.suggestions.filter({ hasText: "Rate limits" }).click();
    await expect.poll(() => markdownEditor.rawText()).toContain("[Rate limits](#rate-limits)");
    // Off the link's line, so it renders.
    await page.keyboard.press("Enter");
    await linkPopover.link("Rate limits").click({ modifiers: ["ControlOrMeta"] });

    await expect(markdownEditor.headingLine("Rate limits")).toBeInViewport();
    await expect(page).toHaveURL(path);
  });

  test("a link written before a move scrolls to its heading every time it is followed", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein } = hierarchy;
    const elsewhere = await api.createVein(shaft.id);
    const own = await api.createNugget(vein.id, uniqueTitle("Own"));
    // The address from before a move: another Vein than the one the Nugget is in.
    const old = `${routes.nugget(shaft.id, elsewhere.id, own.id)}#rate-limits`;
    await api.setContent(own.id, `[again](${old})\n\n${LONG}`);

    await page.goto(routes.nugget(shaft.id, vein.id, own.id));
    for (let time = 0; time < 2; time++) {
      await linkPopover.link("again").click({ modifiers: ["ControlOrMeta"] });
      await expect(markdownEditor.headingLine("Rate limits")).toBeInViewport();
      await expect(page).toHaveURL(`${routes.nugget(shaft.id, vein.id, own.id)}#rate-limits`);
      await markdownEditor.headingLine("Rate limits").hover();
      await page.mouse.wheel(0, -100_000);
      await expect(linkPopover.link("again")).toBeInViewport();
    }
  });

  for (const how of ["typed before picking", "typed after the link", "typed at the end of its title"] as const) {
    test(`a Nugget's heading is offered for a \`#\` ${how}`, async ({
      page,
      api,
      hierarchy,
      markdownEditor,
    }) => {
      const { shaft, vein, nugget: source } = hierarchy;
      const title = uniqueTitle("Target page");
      const target = await api.createNugget(vein.id, title, LONG);
      const path = routes.nugget(shaft.id, vein.id, target.id);

      await page.goto(routes.nugget(shaft.id, vein.id, source.id));
      await markdownEditor.focus();
      await page.keyboard.type(`[[${title}`);
      if (how !== "typed before picking") {
        await markdownEditor.suggestions.filter({ hasText: title }).click();
        await expect.poll(() => markdownEditor.rawText()).toBe(`[${title}](${path})`);
      }
      // Over the hidden address, back to the end of the title.
      if (how === "typed at the end of its title") await page.keyboard.press("ArrowLeft");
      await page.keyboard.type("#");
      await markdownEditor.suggestions.filter({ hasText: "Rate limits" }).click();

      await expect
        .poll(() => markdownEditor.rawText())
        .toBe(`[${title} › Rate limits](${path}#rate-limits)`);
    });
  }

  test("on an Ingot page, a bare #heading scrolls within its own source", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
  }) => {
    const { vein } = hierarchy;
    const source = await api.createNugget(vein.id, uniqueTitle("Source"), `[down](#rate-limits)\n\n${LONG}`);
    const ingot = await api.createIngot([source.id]);

    await page.goto(routes.ingot(ingot.id));
    await linkPopover.readOnlyLink("down").click();

    await expect(markdownEditor.headingLine("Rate limits")).toBeInViewport();
    await expect(page).toHaveURL(routes.ingot(ingot.id));
  });

  test("works with the in-memory router", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    markdownEditor,
    linkPopover,
    quickJump,
  }) => {
    const { shaft, vein } = hierarchy;
    const target = await api.createNugget(vein.id, uniqueTitle("Target"), LONG);
    const title = uniqueTitle("Source");
    await api.createNugget(vein.id, title, `[named](${routes.nugget(shaft.id, vein.id, target.id)}#rate-limits)`);
    await page.addInitScript(() => {
      window.PROSPECTOR_ROUTER = "memory";
    });

    await page.goto("/index.html");
    await quickJump.search(title);
    await quickJump.result("Nugget", title).click();
    await linkPopover.link("named").click({ modifiers: ["ControlOrMeta"] });

    await expect(nuggetPage.heading).toHaveText(target.title);
    await expect(markdownEditor.headingLine("Rate limits")).toBeInViewport();
  });
});
