import type { Page } from "@playwright/test";
import { test, expect } from "./support/fixtures";
import { uniqueTitle } from "./support/api";
import { routes } from "./support/routes";

// PRSP-81: the Trash, as a flyover opened from the header. The Trash is shared by every test
// running in parallel, so each test looks only at rows with its own unique titles.
test.describe("Trash", () => {
  const trashButton = (page: Page) => page.getByRole("button", { name: "Trash" });
  const flyover = (page: Page) => page.getByRole("dialog", { name: "Trash" });
  // The row whose own title is exactly this (a Nugget's location text also contains its Vein's title).
  const row = (page: Page, title: string) =>
    flyover(page)
      .getByRole("listitem")
      .filter({ has: page.getByText(title, { exact: true }) });

  async function open(page: Page) {
    await trashButton(page).click();
    await expect(flyover(page)).toBeVisible();
  }

  test("lists a deleted Nugget with its kind, original location and date", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, uniqueTitle("Doomed"));
    await api.deleteNugget(nugget.id);
    await page.goto(routes.vein(shaft.id, vein.id));
    await open(page);

    const entry = row(page, nugget.title);
    await expect(entry).toContainText("Nugget");
    await expect(entry).toContainText(`${shaft.title} / ${vein.title}`);
    await expect(entry).toContainText(/deleted .*\d{4}/);
  });

  test("is a flyover: Escape and the close button close it, with focus returned", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    await page.goto(routes.vein(shaft.id, vein.id));
    await open(page);
    await page.keyboard.press("Escape");
    await expect(flyover(page)).toBeHidden();
    await expect(trashButton(page)).toBeFocused();

    await open(page);
    await flyover(page).getByRole("button", { name: "Close" }).click();
    await expect(flyover(page)).toBeHidden();
  });

  test("restoring brings the Nugget back, including on the page behind", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, uniqueTitle("Bring back"));
    await api.deleteNugget(nugget.id);
    await page.goto(routes.vein(shaft.id, vein.id));
    // The page's first load has rendered (the Vein's other Nugget), and the deleted one isn't there.
    await expect(
      page.getByRole("main").getByRole("link", { name: hierarchy.nugget.title }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: nugget.title })).toHaveCount(0);

    await open(page);
    await row(page, nugget.title).getByRole("button", { name: "Restore" }).click();
    await expect(row(page, nugget.title)).toHaveCount(0);

    expect((await page.request.get(`/api/nuggets/${nugget.id}`)).status()).toBe(200);
    // Without a reload: the Vein page behind the flyover refetched. (While the flyover is open
    // the page behind is aria-hidden, so close it first.)
    await page.keyboard.press("Escape");
    await expect(flyover(page)).toBeHidden();
    await expect(page.getByRole("main").getByRole("link", { name: nugget.title })).toBeVisible();
  });

  test("restoring under a trashed parent says which parent to restore first", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, uniqueTitle("Orphaned"));
    await api.deleteNugget(nugget.id);
    await api.deleteVein(vein.id);
    await page.goto(routes.shaft(shaft.id));
    await open(page);

    await row(page, nugget.title).getByRole("button", { name: "Restore" }).click();
    await expect(row(page, nugget.title).getByRole("alert")).toHaveText(
      `Restore the vein "${vein.title}" first.`,
    );
    // Still in the Trash, still restorable once its Vein is back.
    await expect(row(page, nugget.title)).toBeVisible();
    await row(page, vein.title).getByRole("button", { name: "Restore" }).click();
    await expect(row(page, vein.title)).toHaveCount(0);
    await row(page, nugget.title).getByRole("button", { name: "Restore" }).click();
    await expect(row(page, nugget.title)).toHaveCount(0);
  });

  test("when the whole Shaft was deleted, it names the Shaft, the entry you can find", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const nugget = await api.createNugget(vein.id, uniqueTitle("Under a shaft"));
    await api.deleteNugget(nugget.id);
    // The Vein goes to the Trash with its Shaft and has no entry of its own.
    await api.deleteShaft(shaft.id);
    await page.goto(routes.home());
    await open(page);

    await row(page, nugget.title).getByRole("button", { name: "Restore" }).click();
    await expect(row(page, nugget.title).getByRole("alert")).toHaveText(
      `Restore the shaft "${shaft.title}" first.`,
    );
  });

  test("deleting for good asks first, and removes the entry", async ({ page, api, hierarchy }) => {
    const { shaft, vein } = hierarchy;
    const gone = await api.createNugget(vein.id, uniqueTitle("Gone"));
    const kept = await api.createNugget(vein.id, uniqueTitle("Kept"));
    await api.deleteNugget(gone.id);
    await api.deleteNugget(kept.id);
    await page.goto(routes.vein(shaft.id, vein.id));
    await open(page);

    // Cancelling the confirmation keeps it.
    await row(page, kept.title).getByRole("button", { name: "Delete forever" }).click();
    await expect(row(page, kept.title)).toContainText("for good");
    await row(page, kept.title).getByRole("button", { name: "Cancel" }).click();
    await expect(row(page, kept.title).getByRole("button", { name: "Restore" })).toBeVisible();

    await row(page, gone.title).getByRole("button", { name: "Delete forever" }).click();
    await row(page, gone.title).getByRole("button", { name: "Confirm delete" }).click();
    await expect(row(page, gone.title)).toHaveCount(0);

    const list = await (await page.request.get("/api/trash")).json();
    const ids = list.map((e: { id: string }) => e.id);
    expect(ids).not.toContain(gone.id);
    expect(ids).toContain(kept.id);
  });
});
