import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { uniqueTitle, waitForApi } from "./support/api";

// PRSP-22: Nugget detail view at the nugget route.
test.describe("Nugget detail view", () => {
  test("shows the title, content and tags", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, undefined, "Some **content**", [
      "auth",
      "backend",
    ]);
    const loaded = waitForApi(page, `/nuggets/${nugget.id}`);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await loaded;

    await expect(nuggetPage.heading).toHaveText(nugget.title);
    // Live preview hides the bold markers.
    await expect(nuggetPage.content).toContainText("Some content");
    await expect(nuggetPage.content.locator(".cm-md-strong")).toHaveText("content");
    await expect(nuggetPage.tags).toHaveText(["auth", "backend"]);
  });

  test("the toolbar sits above the document plate with status, format chip and Details", async ({
    page,
    api,
    hierarchy,
    nuggetPage,
    markdownEditor,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, undefined, "Some **bold** text");
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.input.getByText("bold").click();

    await expect(markdownEditor.formatChip).toHaveText("Bold");
    await expect(nuggetPage.detailsButton).toBeVisible();
    await expect(markdownEditor.saveStatus).toBeAttached();

    // The toolbar is above the plate; the title and the editor are inside it.
    const plate = page.locator('[data-slot="document-plate"]');
    const toolbar = markdownEditor.formatChip;
    expect((await toolbar.boundingBox())!.y).toBeLessThan((await plate.boundingBox())!.y);
    await expect(plate.getByRole("heading", { level: 1 })).toHaveText(nugget.title);
    await expect(plate.getByRole("textbox", { name: "Markdown editor" })).toBeVisible();
  });

  test("the page follows the stored palette", async ({ page, api, hierarchy }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => localStorage.setItem("prospector.palette", "plain-light"));
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, undefined, "Some text");
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    // Plain light's card colour; a dark device would otherwise show Plain dark's.
    await expect(page.locator('[data-slot="document-plate"]')).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
  });

  test("unknown nugget id shows a not-found state", async ({
    page,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein } = hierarchy;
    const loaded = waitForApi(page, "/nuggets/does-not-exist");
    await page.goto(routes.nugget(shaft.id, vein.id, "does-not-exist"));
    await loaded;

    await expect(nuggetPage.notFound).toBeVisible();
  });

  test("details dialog edits the title and tags", async ({
    page,
    hierarchy,
    breadcrumb,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);

    const newTitle = uniqueTitle("Renamed");
    await nuggetPage.detailsButton.click();
    await nuggetPage.titleInput.fill(newTitle);
    await nuggetPage.tagsInput.fill("alpha, beta,");
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();

    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.heading).toHaveText(newTitle);
    await expect(nuggetPage.tags).toHaveText(["alpha", "beta"]);
    await breadcrumb.expectTrail([shaft.title, vein.title, newTitle]);
  });

  test("details dialog moves the nugget to another vein", async ({
    page,
    api,
    hierarchy,
    breadcrumb,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const target = await api.createVein(shaft.id);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);

    await nuggetPage.detailsButton.click();
    await nuggetPage.chooseVein(target.title);
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(routes.nugget(shaft.id, target.id, nugget.id));
    await breadcrumb.expectTrail([shaft.title, target.title, nugget.title]);
  });

  test("details dialog deletes the nugget and returns to its vein", async ({
    page,
    request,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);

    await nuggetPage.detailsButton.click();
    await nuggetPage.dialog.getByRole("button", { name: "Delete" }).click();
    await nuggetPage.dialog.getByRole("button", { name: "Confirm delete" }).click();

    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
    expect((await request.get(`/api/nuggets/${nugget.id}`)).status()).toBe(404);
  });

  test("details dialog shows validation errors from the API", async ({
    page,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);

    await nuggetPage.detailsButton.click();
    await nuggetPage.titleInput.fill("");
    await nuggetPage.dialog.getByRole("button", { name: "Save" }).click();

    await expect(nuggetPage.dialogError).toBeVisible();
    await expect(nuggetPage.dialog).toBeVisible();
  });

  test("breadcrumb ancestors still link back up", async ({
    page,
    breadcrumb,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(nuggetPage.heading).toHaveText(nugget.title);
    await breadcrumb.expectTrail([shaft.title, vein.title, nugget.title]);

    await breadcrumb.clickSegment(vein.title);
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
  });
});
