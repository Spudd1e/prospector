import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { uniqueTitle } from "./support/api";

// PRSP-79: create, rename, move and delete Veins in the UI.
test.describe("Vein management", () => {
  test("creates a Vein in the current Shaft without a reload", async ({
    page,
    api,
    veinList,
  }) => {
    const shaft = await api.createShaft();
    await page.goto(routes.shaft(shaft.id));
    const title = uniqueTitle("New vein");

    await veinList.newButton.click();
    await veinList.createTitleInput.fill(title);
    await veinList.createDialog.getByRole("button", { name: "Create" }).click();

    await expect(veinList.createDialog).toBeHidden();
    await expect(veinList.card(title)).toBeVisible();
  });

  test("renames a Vein", async ({ page, hierarchy, veinList }) => {
    const { shaft, vein } = hierarchy;
    await page.goto(routes.shaft(shaft.id));
    const newTitle = uniqueTitle("Renamed vein");

    await veinList.detailsButton(vein.title).click();
    await veinList.detailsTitleInput.fill(newTitle);
    await veinList.detailsDialog.getByRole("button", { name: "Save" }).click();

    await expect(veinList.detailsDialog).toBeHidden();
    await expect(veinList.card(newTitle)).toBeVisible();
    await expect(veinList.card(vein.title)).toHaveCount(0);
  });

  test("moves a Vein to another Shaft and the breadcrumb follows", async ({
    page,
    api,
    hierarchy,
    veinList,
    breadcrumb,
  }) => {
    const { shaft, vein } = hierarchy;
    const other = await api.createShaft();
    await page.goto(routes.shaft(shaft.id));

    await veinList.detailsButton(vein.title).click();
    await veinList.chooseShaft(other.title);
    await veinList.detailsDialog.getByRole("button", { name: "Save" }).click();

    await expect(veinList.detailsDialog).toBeHidden();
    await expect(veinList.card(vein.title)).toHaveCount(0);

    await page.goto(routes.shaft(other.id));
    await expect(veinList.card(vein.title)).toBeVisible();
    await veinList.card(vein.title).click();
    await breadcrumb.expectTrail([other.title, vein.title]);
  });

  test("deleting a Vein removes it and its Nuggets and sends them to the Trash", async ({
    page,
    request,
    hierarchy,
    veinList,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.shaft(shaft.id));

    await veinList.detailsButton(vein.title).click();
    await veinList.detailsDialog.getByRole("button", { name: "Delete" }).click();
    await expect(veinList.detailsDialog).toContainText("move to the Trash");
    await veinList.detailsDialog
      .getByRole("button", { name: "Confirm delete" })
      .click();

    await expect(veinList.detailsDialog).toBeHidden();
    await expect(veinList.card(vein.title)).toHaveCount(0);

    const trash = await (await request.get("/api/trash")).json();
    expect(trash.map((e: { id: string }) => e.id)).toContain(vein.id);
    expect((await request.get(`/api/nuggets/${nugget.id}`)).status()).toBe(404);
  });
});
