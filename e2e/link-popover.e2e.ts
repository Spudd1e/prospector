import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// Issue PRSP-72: Editor link popover.
test.describe("Editor link popover", () => {
  test.beforeEach(async ({ page, api, hierarchy, linkPopover }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, "Links", "See [the docs](https://example.com/docs) now");
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(linkPopover.link("the docs")).toBeVisible();
  });

  test("editing a link's text and URL keeps the Markdown form", async ({
    page,
    linkPopover,
    markdownEditor,
  }) => {
    await linkPopover.link("the docs").click();
    await expect(linkPopover.textField).toHaveValue("the docs");
    await expect(linkPopover.urlField).toHaveValue("https://example.com/docs");

    await linkPopover.textField.fill("the guide");
    await linkPopover.urlField.fill("https://example.com/guide");
    await expect.poll(() => markdownEditor.rawText()).toBe(
      "See [the guide](https://example.com/guide) now",
    );
    await expect(markdownEditor.saveStatus).toHaveText("Saved");

    await page.reload();
    await expect(linkPopover.link("the guide")).toBeVisible();
    await expect.poll(() => markdownEditor.rawText()).toBe(
      "See [the guide](https://example.com/guide) now",
    );
  });

  test("Open link opens the URL in a new tab", async ({ page, linkPopover }) => {
    await page.context().route("https://example.com/**", (route) =>
      route.fulfill({ body: "<title>Example</title>", contentType: "text/html" }),
    );
    await linkPopover.link("the docs").click();
    const popup = page.waitForEvent("popup");
    await linkPopover.openButton.click();
    await expect(await popup).toHaveURL("https://example.com/docs");
  });

  test("clicking the link again while the popover is open raises no error", async ({
    page,
    linkPopover,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

    await linkPopover.link("the docs").click();
    await expect(linkPopover.textField).toBeFocused();
    // The popover sits below the line, so the link itself stays clickable.
    await linkPopover.link("the docs").click();

    await expect(linkPopover.textField).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("one undo restores the link after editing the URL, and Escape closes the popover", async ({
    page,
    linkPopover,
    markdownEditor,
  }) => {
    await linkPopover.link("the docs").click();
    await linkPopover.urlField.fill("https://example.com/a/long/new/url");
    await page.keyboard.press("Escape");
    await expect(linkPopover.dialog).toBeHidden();
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => markdownEditor.rawText()).toBe(
      "See [the docs](https://example.com/docs) now",
    );
  });
});
