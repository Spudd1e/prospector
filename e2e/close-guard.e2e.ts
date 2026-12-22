import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-92: nothing is lost silently when the desktop app is asked to close.
test.describe("Closing the app", () => {
  test.beforeEach(async ({ closeGuard }) => {
    await closeGuard.installHost();
  });

  test("saves an edit still waiting to auto-save, then closes", async ({
    page,
    hierarchy,
    markdownEditor,
    closeGuard,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    // Frozen, so the auto-save's own timer never fires.
    await page.clock.install();
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.keyboard.type("last words");

    await closeGuard.requestClose();

    await expect.poll(() => closeGuard.answers()).toEqual(["asked", "close"]);
    const saved = await page.request.get(`/api/nuggets/${nugget.id}`);
    expect((await saved.json()).content).toBe("last words");
  });

  test("stays open and says so when the save fails", async ({
    page,
    hierarchy,
    markdownEditor,
    closeGuard,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.route(`**/api/nuggets/${nugget.id}`, (route) =>
      route.request().method() === "PATCH" ? route.abort() : route.continue(),
    );
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
    await page.keyboard.type("last words");

    await closeGuard.requestClose();
    await expect(closeGuard.failed).toBeVisible();
    await closeGuard.keepEditing.click();
    await expect(closeGuard.failed).toBeHidden();
    expect(await closeGuard.answers()).toEqual(["asked", "stay"]);

    await closeGuard.requestClose();
    await closeGuard.closeAnyway.click();
    expect(await closeGuard.answers()).toEqual(["asked", "stay", "asked", "close"]);
  });

  test("still warns after leaving a page whose last save failed", async ({
    page,
    hierarchy,
    markdownEditor,
    sidebar,
    closeGuard,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.route(`**/api/nuggets/${nugget.id}`, (route) =>
      route.request().method() === "PATCH" ? route.abort() : route.continue(),
    );
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
    await page.keyboard.type("last words");
    const failed = page.waitForEvent("requestfailed");
    await sidebar.smeltLink.click();
    await failed;

    await closeGuard.requestClose();

    await expect(closeGuard.failed).toBeVisible();
  });

  test("warns over an open dialog with changes, and keeping on leaves them", async ({
    page,
    shaftList,
    closeGuard,
  }) => {
    await page.goto(routes.home());
    await shaftList.newButton.click();
    await shaftList.createTitleInput.fill("Half typed");

    await closeGuard.requestClose();
    await expect(closeGuard.unsaved).toBeVisible();
    await closeGuard.keepEditing.click();

    await expect(shaftList.createTitleInput).toHaveValue("Half typed");
    expect(await closeGuard.answers()).toEqual(["asked", "stay"]);
  });

  test("closes straight away from a dialog with nothing changed", async ({
    page,
    shaftList,
    closeGuard,
  }) => {
    await page.goto(routes.home());
    await shaftList.newButton.click();

    await closeGuard.requestClose();

    await expect.poll(() => closeGuard.answers()).toEqual(["asked", "close"]);
  });

  test("warns about changed Nugget details", async ({
    page,
    hierarchy,
    nuggetPage,
    closeGuard,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    await nuggetPage.titleInput.fill("Renamed");

    await closeGuard.requestClose();

    await expect(closeGuard.unsaved).toBeVisible();
    await closeGuard.keepEditing.click();
    await expect(nuggetPage.titleInput).toHaveValue("Renamed");
  });

  test("warns about changed Vein and Ingot details", async ({
    page,
    api,
    hierarchy,
    veinList,
    closeGuard,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.shaft(shaft.id));
    await veinList.detailsButton(vein.title).first().click();
    await veinList.detailsTitleInput.fill("Renamed");
    await closeGuard.requestClose();
    await expect(closeGuard.unsaved).toBeVisible();

    const ingot = await api.createIngot([nugget.id], uniqueTitle("Docs"));
    await page.goto(routes.vault());
    await page.getByRole("button", { name: `Details for ${ingot.title}` }).click();
    await page.getByRole("dialog", { name: "Ingot details" }).getByLabel("Description").fill("New");
    await closeGuard.requestClose();
    await expect(closeGuard.unsaved).toBeVisible();
  });

  test("warns about a smelt in progress and an unsaved resmelt", async ({
    page,
    api,
    hierarchy,
    smeltPage,
    closeGuard,
  }) => {
    await page.goto(routes.smelt());
    await smeltPage.titleInput.fill("Half smelted");
    await closeGuard.requestClose();
    await expect(closeGuard.unsaved).toBeVisible();

    const other = await api.createNugget(hierarchy.vein.id);
    const ingot = await api.createIngot([hierarchy.nugget.id, other.id]);
    await page.goto(routes.ingot(ingot.id));
    await page.getByRole("button", { name: "Resmelt" }).click();
    await closeGuard.requestClose();
    await expect.poll(() => closeGuard.answers()).toEqual(["asked", "close"]);

    await smeltPage.remove(other.title);
    await closeGuard.requestClose();
    await expect(closeGuard.unsaved).toBeVisible();
  });
});

test("in a browser, with no host to answer, nothing listens for a close", async ({ page }) => {
  await page.goto(routes.home());
  await expect(page.getByRole("main")).not.toBeEmpty();

  expect(await page.evaluate(() => typeof window.prospectorRequestClose)).toBe("undefined");
});
