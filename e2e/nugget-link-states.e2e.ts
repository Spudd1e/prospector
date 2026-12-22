import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

const GONE = "3f2b8c1a-9d4e-4a7b-8c2d-1e5f6a7b8c9d";

// PRSP-182: mark broken Nugget links and follow moved ones
test.describe("Broken and moved Nugget links", () => {
  test("marks trashed and missing targets, and clears the mark after a restore", async ({
    page,
    api,
    hierarchy,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const gone = routes.nugget(shaft.id, vein.id, GONE);
    const source = await api.createNugget(
      vein.id,
      "Source",
      `Links:\n\n[trashed](${routes.nugget(shaft.id, vein.id, target.id)}) [gone](${gone})`,
    );
    await api.deleteNugget(target.id);
    const ingot = await api.createIngot([source.id]);

    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await expect(linkPopover.marked("In the Trash")).toHaveText("trashed");
    await expect(linkPopover.marked("Missing Nugget")).toHaveText("gone");

    await page.goto(routes.ingot(ingot.id));
    await expect(linkPopover.marked("In the Trash")).toHaveText("trashed");

    await api.restore(target.id);
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    // The other mark shows the links have been checked.
    await expect(linkPopover.marked("Missing Nugget")).toHaveText("gone");
    await expect(linkPopover.marked("In the Trash")).toHaveCount(0);
  });

  test("marks a link once it is saved, and unmarks it when restored from the Trash panel", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
    trash,
  }) => {
    const { shaft, vein, nugget: source } = hierarchy;
    const target = await api.createNugget(vein.id);
    await api.deleteNugget(target.id);
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));
    await markdownEditor.focus();

    await page.keyboard.insertText(`[typed](${routes.nugget(shaft.id, vein.id, target.id)})\n`);

    await expect(linkPopover.marked("In the Trash")).toHaveText("typed");
    await trash.openButton.click();
    await trash.restoreButton(target.title).click();
    await expect(trash.restoreButton(target.title)).toHaveCount(0);
    await trash.doneButton.click();
    await expect(linkPopover.link("typed")).toBeVisible();
    await expect(linkPopover.marked("In the Trash")).toHaveCount(0);
  });

  test("editing a URL in angle brackets keeps them", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein } = hierarchy;
    const source = await api.createNugget(vein.id, "Source", "see\n\n<https://example.com/a>");
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));

    await linkPopover.link("https://example.com/a").click();
    await linkPopover.urlField.fill("https://example.com/b");

    await expect.poll(() => markdownEditor.rawText()).toBe("see\n\n<https://example.com/b>");
  });

  test("a link to a moved Nugget lands on its current address", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    breadcrumb,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const oldPath = routes.nugget(shaft.id, vein.id, target.id);
    const source = await api.createNugget(vein.id, "Source", `[named](${oldPath})`);
    const newShaft = await api.createShaft();
    const newVein = await api.createVein(newShaft.id);
    await api.moveNugget(target.id, newVein.id);
    const sourcePath = routes.nugget(shaft.id, vein.id, source.id);

    await page.goto(sourcePath);
    await linkPopover.link("named").click({ modifiers: ["ControlOrMeta"] });

    await expect(page).toHaveURL(routes.nugget(newShaft.id, newVein.id, target.id));
    await expect(nuggetPage.heading).toHaveText(target.title);
    await breadcrumb.expectTrail([newShaft.title, newVein.title, target.title]);
    // The old address was replaced, so Back leaves rather than bouncing forward again.
    await page.goBack();
    await expect(page).toHaveURL(sourcePath);
  });

  test("a pasted URL opens the link editor, which can give it a text", async ({
    page,
    api,
    hierarchy,
    markdownEditor,
    linkPopover,
  }) => {
    const { shaft, vein, nugget: target } = hierarchy;
    const url = `http://elsewhere.test${routes.nugget(shaft.id, vein.id, target.id)}`;
    const source = await api.createNugget(vein.id, "Source", `see\n\n${url}`);
    await page.goto(routes.nugget(shaft.id, vein.id, source.id));

    await linkPopover.link(url).click();

    await expect(linkPopover.textField).toHaveValue("");
    await expect(linkPopover.urlField).toHaveValue(url);
    await linkPopover.textField.fill("named");
    await expect.poll(() => markdownEditor.rawText()).toBe(`see\n\n[named](${url})`);
    await linkPopover.textField.fill("");
    await expect.poll(() => markdownEditor.rawText()).toBe(`see\n\n${url}`);
  });
});
