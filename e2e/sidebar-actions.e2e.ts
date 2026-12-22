import type { Locator, Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-86: managing the mine from the tree. Each test looks only at rows with its own unique titles.
test.describe("Sidebar actions", () => {
  const tree = (page: Page) => page.getByRole("tree", { name: "Mine" });
  const item = (page: Page, title: string) =>
    tree(page).getByRole("treeitem", { name: title, exact: true });
  const menuButton = (page: Page, title: string) =>
    item(page, title).getByRole("button", { name: `Actions for ${title}` });
  const menuItem = (page: Page, name: string) =>
    page.getByRole("menu").getByRole("menuitem", { name, exact: true });
  // Fires the drag events directly: the shared test database makes the tree long, and a mouse
  // drag across a scrolled list is not reliable.
  const drag = async (page: Page, from: Locator, to: Locator) => {
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    await from.dispatchEvent("dragstart", { dataTransfer });
    await to.dispatchEvent("dragover", { dataTransfer });
    await to.dispatchEvent("drop", { dataTransfer });
    await from.dispatchEvent("dragend", { dataTransfer });
  };
  const expand = (page: Page, title: string) =>
    item(page, title).locator('[data-slot="tree-toggle"]').click();

  test("closing the details opened from the tree asks before discarding", async ({
    page,
    hierarchy,
    nuggetPage,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await item(page, nugget.title).hover();
    await menuButton(page, nugget.title).click();
    await menuItem(page, "Rename").click();
    await nuggetPage.titleInput.fill("Changed");

    await nuggetPage.dialog.getByRole("button", { name: "Cancel" }).click();
    await nuggetPage.discardDialog.getByRole("button", { name: "Discard changes" }).click();
    await expect(nuggetPage.dialog).toBeHidden();
    await expect(item(page, nugget.title)).toBeVisible();
  });

  test("each kind's menu offers its own actions", async ({ page, hierarchy }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    const offered = async (title: string) => {
      await item(page, title).hover();
      await menuButton(page, title).click();
      const names = await page.getByRole("menuitem").allTextContents();
      await page.keyboard.press("Escape");
      return names;
    };
    expect(await offered(shaft.title)).toEqual(["New vein", "Rename", "Delete"]);
    expect(await offered(vein.title)).toEqual(["New nugget", "Rename", "Move", "Delete"]);
    expect(await offered(nugget.title)).toEqual(["Rename", "Move", "Delete"]);
  });

  test("a new Shaft, Vein and Nugget are created from the tree", async ({ page, hierarchy }) => {
    const { shaft, vein } = hierarchy;
    const newShaft = uniqueTitle("Tree shaft");
    const newVein = uniqueTitle("Tree vein");
    await page.goto(routes.home());

    await tree(page).waitFor();
    await page
      .getByRole("complementary", { name: "Sidebar" })
      .getByRole("button", { name: "New shaft", exact: true })
      .click();
    await page.getByRole("dialog").getByLabel("Title").fill(newShaft);
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await expect(item(page, newShaft)).toBeVisible();

    await menuButton(page, shaft.title).click();
    await menuItem(page, "New vein").click();
    await page.getByRole("dialog").getByLabel("Title").fill(newVein);
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await expect(item(page, newVein)).toBeVisible();

    await menuButton(page, vein.title).click();
    await menuItem(page, "New nugget").click();
    await expect(page).toHaveURL(/\/nuggets\/[^/]+$/);
    await expect(page.getByRole("dialog", { name: "Nugget details" })).toBeVisible();
  });

  test("renames and deletes from the menu; deleting the open page goes to its parent", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const renamed = uniqueTitle("Renamed in tree");
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(item(page, nugget.title)).toBeVisible();

    await menuButton(page, nugget.title).click();
    await menuItem(page, "Rename").click();
    await page.getByRole("dialog").getByLabel("Title").fill(renamed);
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(item(page, renamed)).toBeVisible();
    await expect(item(page, nugget.title)).toHaveCount(0);
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, nugget.id));

    await menuButton(page, renamed).click();
    await menuItem(page, "Delete").click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm delete" }).click();
    await expect(item(page, renamed)).toHaveCount(0);
    await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
  });

  test("right-click opens the same menu", async ({ page, hierarchy }) => {
    await page.goto(routes.home());
    await item(page, hierarchy.shaft.title).click({ button: "right" });
    await expect(menuItem(page, "New vein")).toBeVisible();
  });

  test("moves a Vein to another Shaft and a Nugget to another Vein by drag and drop", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const otherShaft = await api.createShaft();
    const otherVein = await api.createVein(shaft.id);
    await page.goto(routes.shaft(shaft.id));
    await expand(page, vein.title);
    await expect(item(page, nugget.title)).toBeVisible();

    // A Nugget onto a Vein: the Vein opens and shows it.
    await drag(page, item(page, nugget.title), item(page, otherVein.title));
    await expect(item(page, nugget.title)).toBeVisible();
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/veins/${otherVein.id}/nuggets`);
        return (await res.json()).map((n: { id: string }) => n.id);
      })
      .toContain(nugget.id);

    // A Vein onto a Shaft: the Shaft opens and shows it.
    await drag(page, item(page, otherVein.title), item(page, otherShaft.title));
    await expect(item(page, otherVein.title)).toBeVisible();
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/veins?shaftId=${otherShaft.id}`);
        return (await res.json()).map((v: { id: string }) => v.id);
      })
      .toContain(otherVein.id);
  });

  test("an invalid drop does nothing", async ({ page, api, hierarchy }) => {
    const { shaft, vein } = hierarchy;
    const otherShaft = await api.createShaft();
    await page.goto(routes.shaft(shaft.id));
    await expect(item(page, vein.title)).toBeVisible();

    // A Vein dropped on the Shaft it already sits in changes nothing.
    await drag(page, item(page, vein.title), item(page, shaft.title));
    await expect(item(page, vein.title)).toBeVisible();
    const veins = await (await page.request.get(`/api/veins?shaftId=${shaft.id}`)).json();
    expect(veins.map((v: { id: string }) => v.id)).toContain(vein.id);
    const other = await (await page.request.get(`/api/veins?shaftId=${otherShaft.id}`)).json();
    expect(other).toHaveLength(0);
  });
});
