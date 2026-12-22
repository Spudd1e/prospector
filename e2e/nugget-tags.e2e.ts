import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { uniqueTitle } from "./support/api";

// PRSP-153: pick tags from a searchable list. Tags are shared across the e2e database, so each
// test uses its own suffix.
const suffix = () => Math.random().toString(36).slice(2, 8);

test.describe("Nugget tag picker", () => {
  test("searches the tags in use, picks one, creates one and removes one", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const id = suffix();
    await api.createNugget(vein.id, uniqueTitle("Other"), "", [`alpha-${id}`, `beta-${id}`]);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();

    await nuggetPage.tagsInput.fill(`a-${id}`);
    await expect(nuggetPage.tagOptions).toHaveText([
      `alpha-${id}`,
      `beta-${id}`,
      `Create "a-${id}"`,
    ]);
    await nuggetPage.tagOptions.filter({ hasText: `beta-${id}` }).click();
    await nuggetPage.tagsInput.fill(`New Tag ${id},`);
    await expect(nuggetPage.chosenTags).toHaveText([`beta-${id}`, `new-tag-${id}`]);

    await nuggetPage.removeTag(`beta-${id}`);
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();

    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.tags).toHaveText([`new-tag-${id}`]);
  });

  test("works from the keyboard, with Escape closing only the list", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const id = suffix();
    await api.createNugget(vein.id, uniqueTitle("Other"), "", [`one-${id}`, `two-${id}`]);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();

    await nuggetPage.tagsInput.fill(id);
    await expect(nuggetPage.tagOptions).toHaveCount(3);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(nuggetPage.chosenTags).toHaveText([`two-${id}`]);
    await expect(nuggetPage.dialog).toBeVisible();

    await nuggetPage.tagsInput.fill(`fresh-${id}`);
    await page.keyboard.press("Enter");
    await expect(nuggetPage.chosenTags).toHaveText([`two-${id}`, `fresh-${id}`]);

    await nuggetPage.tagsInput.fill(id);
    await expect(nuggetPage.tagOptions.first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nuggetPage.tagOptions).toHaveCount(0);
    await expect(nuggetPage.dialog).toBeVisible();
  });

  test("closing with unsaved changes asks first; Keep editing and Discard changes", async ({
    page,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    const tag = `kept-${suffix()}`;
    await nuggetPage.tagsInput.fill(`${tag},`);

    await nuggetPage.dialog.getByRole("button", { name: "Cancel" }).click();
    await nuggetPage.discardDialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(nuggetPage.discardDialog).toBeHidden();
    await expect(nuggetPage.chosenTags).toHaveText([tag]);

    // Escape is another way of closing; the list is shut first by blurring the tag field.
    await nuggetPage.titleInput.focus();
    await page.keyboard.press("Escape");
    await nuggetPage.discardDialog.getByRole("button", { name: "Discard changes" }).click();
    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.tags).toHaveCount(0);
  });

  test("closing with no changes does not ask", async ({ page, hierarchy, nuggetPage }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    await expect(nuggetPage.dialog).toBeVisible();

    await nuggetPage.dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.discardDialog).toBeHidden();
  });

  test("the close button and the backdrop ask too, and Escape on the prompt keeps editing", async ({
    page,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    await nuggetPage.titleInput.fill("Changed");

    await nuggetPage.dialog.getByRole("button", { name: "Close" }).click();
    await expect(nuggetPage.discardDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nuggetPage.discardDialog).toBeHidden();
    await expect(nuggetPage.titleInput).toHaveValue("Changed");

    await page.mouse.click(5, 5);
    await expect(nuggetPage.discardDialog).toBeVisible();
  });
});
