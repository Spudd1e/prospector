import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { uniqueTitle, waitForApi } from "./support/api";

// PRSP-78: create, rename and delete Shafts in the UI.
test.describe("Shaft management", () => {
  test("creates a Shaft from the list without a reload", async ({
    page,
    shaftList,
  }) => {
    await page.goto(routes.home());
    const title = uniqueTitle("New shaft");

    await shaftList.newButton.click();
    await shaftList.createTitleInput.fill(title);
    await shaftList.createDialog.getByRole("button", { name: "Create" }).click();

    await expect(shaftList.createDialog).toBeHidden();
    await expect(shaftList.card(title)).toBeVisible();
  });

  test("shows API errors in the dialog", async ({ page, shaftList }) => {
    await page.route("**/api/shafts", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 422,
            contentType: "application/json",
            body: JSON.stringify({ error: "Title is required" }),
          })
        : route.continue(),
    );
    await page.goto(routes.home());

    await shaftList.newButton.click();
    await shaftList.createTitleInput.fill("Anything");
    await shaftList.createDialog.getByRole("button", { name: "Create" }).click();

    await expect(shaftList.createDialog.getByRole("alert")).toHaveText(
      "Title is required",
    );
  });

  test("renames a Shaft", async ({ page, api, shaftList }) => {
    const shaft = await api.createShaft();
    await page.goto(routes.home());
    const newTitle = uniqueTitle("Renamed shaft");

    await shaftList.detailsButton(shaft.title).click();
    await shaftList.detailsTitleInput.fill(newTitle);
    await shaftList.detailsDialog.getByRole("button", { name: "Save" }).click();

    await expect(shaftList.detailsDialog).toBeHidden();
    await expect(shaftList.card(newTitle)).toBeVisible();
    await expect(shaftList.card(shaft.title)).toHaveCount(0);
  });

  test("deleting a Shaft removes it, shows not-found and sends it to the Trash", async ({
    page,
    request,
    hierarchy,
    shaftList,
  }) => {
    const { shaft } = hierarchy;
    await page.goto(routes.home());

    await shaftList.detailsButton(shaft.title).click();
    await shaftList.detailsDialog.getByRole("button", { name: "Delete" }).click();
    await expect(shaftList.detailsDialog).toContainText("move to the Trash");
    await shaftList.detailsDialog
      .getByRole("button", { name: "Confirm delete" })
      .click();

    await expect(shaftList.detailsDialog).toBeHidden();
    await expect(shaftList.card(shaft.title)).toHaveCount(0);

    const loaded = waitForApi(page, "/shafts");
    await page.goto(routes.shaft(shaft.id));
    await loaded;
    await expect(shaftList.notFound).toBeVisible();

    const trash = await (await request.get("/api/trash")).json();
    expect(trash.map((e: { id: string }) => e.id)).toContain(shaft.id);
  });
});
