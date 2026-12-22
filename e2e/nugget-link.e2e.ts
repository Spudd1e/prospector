import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

test.describe("Link to a Nugget", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("Ctrl+click and Open link go to the linked Nugget in the same tab", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const targetPath = routes.nugget(shaft.id, vein.id, target.id);
    // A different host, as in a link copied from another address of the same app.
    const url = `http://elsewhere.test${targetPath}`;
    const source = await api.createNugget(vein.id, "Source", `[named](${url})\n\n${url}`);
    const sourcePath = routes.nugget(shaft.id, vein.id, source.id);

    for (const text of ["named", url]) {
      await page.goto(sourcePath);
      await linkPopover.link(text).click({ modifiers: ["ControlOrMeta"] });
      await expect(nuggetPage.heading).toHaveText(target.title);
      await expect(page).toHaveURL(targetPath);
    }

    await page.goto(sourcePath);
    await linkPopover.link("named").click();
    await linkPopover.openButton.click();
    await expect(nuggetPage.heading).toHaveText(target.title);
    expect(page.context().pages()).toHaveLength(1);
  });

  test("a pasted URL follows from its very end; addresses that can't be followed stay plain", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const url = `http://elsewhere.test${routes.nugget(shaft.id, vein.id, target.id)}`;
    const source = await api.createNugget(vein.id, "Source", `www.example.com me@example.com\n\n${url}`);
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));

    const link = linkPopover.link(url);
    await expect(link).toBeVisible();
    await expect(linkPopover.link("example.com")).toHaveCount(0);
    const box = (await link.boundingBox())!;
    // The URL may wrap, so aim at the end of its last line.
    const end = await link.evaluate((el) => {
      const last = [...el.getClientRects()].at(-1)!;
      return { x: last.right - 1, y: last.top + last.height / 2 };
    });
    await link.click({ modifiers: ["ControlOrMeta"], position: { x: end.x - box.x, y: end.y - box.y } });

    await expect(nuggetPage.heading).toHaveText(target.title);
  });

  test("a link on an Ingot page opens its Nugget on a plain click", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const targetPath = routes.nugget(shaft.id, vein.id, target.id);
    const source = await api.createNugget(vein.id, "Source", `[named](${targetPath})`);
    const ingot = await api.createIngot([source.id]);

    await page.goto(routes.ingot(ingot.id));
    await linkPopover.readOnlyLink("named").click();

    await expect(nuggetPage.heading).toHaveText(target.title);
  });

  test("Copy link puts the Nugget's URL on the clipboard", async ({
    page,
    baseURL,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const path = routes.nugget(shaft.id, vein.id, nugget.id);
    await page.goto(path);

    await nuggetPage.copyLinkButton.click();

    await expect(nuggetPage.copyLinkButton).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      new URL(path, baseURL).href,
    );
  });
});
