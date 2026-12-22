import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { uniqueTitle } from "./support/api";

// PRSP-80: create Nuggets from a Vein.
test.describe("Create a Nugget", () => {
  test("New nugget opens the new Nugget with its title ready to edit", async ({
    page,
    api,
    nuggetList,
    nuggetPage,
  }) => {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect(nuggetList.empty).toBeVisible();

    await nuggetList.newButton.click();

    await expect(page).toHaveURL(
      new RegExp(`${routes.vein(shaft.id, vein.id)}/nuggets/[^/]+$`),
    );
    await expect(nuggetPage.dialog).toBeVisible();
    await expect(nuggetPage.titleInput).toBeFocused();

    const title = uniqueTitle("Fresh idea");
    await nuggetPage.titleInput.fill(title);
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();
    await expect(nuggetPage.heading).toHaveText(title);
  });

  test("the new Nugget appears in the Vein's list", async ({
    page,
    hierarchy,
    nuggetList,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect(nuggetList.link(nugget.title)).toBeVisible();

    await nuggetList.newButton.click();
    await expect(nuggetPage.dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await page.goto(routes.vein(shaft.id, vein.id));

    await expect(nuggetList.link("Untitled")).toBeVisible();
    await expect(nuggetList.link(nugget.title)).toBeVisible();
  });

  test("opening another Nugget afterwards does not open the dialog", async ({
    page,
    hierarchy,
    nuggetList,
    nuggetPage,
    sidebar,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.vein(shaft.id, vein.id));
    await nuggetList.newButton.click();
    await expect(nuggetPage.dialog).toBeVisible();
    await page.keyboard.press("Escape");

    await sidebar.row(nugget.title).click();

    await expect(nuggetPage.heading).toHaveText(nugget.title);
    await expect(nuggetPage.dialog).toBeHidden();
  });

  test("a Nugget created while another is open gets the dialog", async ({
    page,
    hierarchy,
    nuggetPage,
    sidebar,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);

    await sidebar.row(vein.title).hover();
    await sidebar.row(vein.title).getByRole("button", { name: `Actions for ${vein.title}` }).click();
    await page.getByRole("menu").getByRole("menuitem", { name: "New nugget", exact: true }).click();

    await expect(nuggetPage.dialog).toBeVisible();
    await expect(nuggetPage.titleInput).toBeFocused();
  });

  test("a reload of the new Nugget does not reopen the dialog", async ({
    page,
    api,
    nuggetList,
    nuggetPage,
  }) => {
    const shaft = await api.createShaft();
    const vein = await api.createVein(shaft.id);
    await page.goto(routes.vein(shaft.id, vein.id));
    await nuggetList.newButton.click();
    await expect(nuggetPage.dialog).toBeVisible();
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(nuggetPage.heading).toHaveText("Untitled");
    await expect(nuggetPage.dialog).toBeHidden();
  });
});
