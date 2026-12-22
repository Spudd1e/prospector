import type { Page } from "@playwright/test";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-85: the sidebar can be resized and hidden, and remembers it per device.
test.describe("Sidebar layout", () => {
  const sidebar = (page: Page) => page.getByRole("complementary", { name: "Sidebar" });
  const handle = (page: Page) => page.getByRole("separator", { name: "Resize sidebar" });
  const width = async (page: Page) => (await sidebar(page).boundingBox())!.width;

  test("dragging the handle resizes the sidebar within the limits and it persists", async ({
    page,
  }) => {
    await page.goto(routes.home());
    await expect(sidebar(page)).toBeVisible();
    expect(await width(page)).toBeCloseTo(280, 0);

    const box = (await handle(page).boundingBox())!;
    const y = box.y + box.height / 2;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();
    expect(await width(page)).toBeCloseTo(340, 0);

    // Far past either limit clamps to it.
    await page.mouse.move(x + 60, y);
    await page.mouse.down();
    await page.mouse.move(1200, y, { steps: 5 });
    await page.mouse.up();
    expect(await width(page)).toBeCloseTo(480, 0);
    await page.mouse.move(480, y);
    await page.mouse.down();
    await page.mouse.move(5, y, { steps: 5 });
    await page.mouse.up();
    expect(await width(page)).toBeCloseTo(200, 0);

    await page.reload();
    await expect(sidebar(page)).toBeVisible();
    expect(await width(page)).toBeCloseTo(200, 0);
  });

  test("arrow keys resize and double-click resets to the default", async ({ page }) => {
    await page.goto(routes.home());
    await handle(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "296");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "264");

    await handle(page).dblclick();
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "280");
  });

  test("the header toggle collapses and expands the sidebar, and the state persists", async ({
    page,
  }) => {
    await page.goto(routes.home());
    await expect(sidebar(page)).toBeVisible();

    await page.getByRole("button", { name: "Hide sidebar" }).click();
    await expect(sidebar(page)).toBeHidden();

    await page.reload();
    await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
    await expect(sidebar(page)).toBeHidden();

    await page.getByRole("button", { name: "Show sidebar" }).click();
    await expect(sidebar(page)).toBeVisible();
  });

  test("a bad stored layout falls back to the defaults, and expanded nodes persist", async ({
    page,
    hierarchy,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("prospector.sidebar.layout", "not json");
      }
    });
    await page.goto(routes.home());
    await expect(sidebar(page)).toBeVisible();
    expect(await width(page)).toBeCloseTo(280, 0);

    const tree = page.getByRole("tree", { name: "Mine" });
    await tree
      .getByRole("treeitem", { name: hierarchy.shaft.title, exact: true })
      .locator('[data-slot="tree-toggle"]')
      .click();
    await expect(
      tree.getByRole("treeitem", { name: hierarchy.vein.title, exact: true }),
    ).toBeVisible();

    await page.reload();
    await expect(
      tree.getByRole("treeitem", { name: hierarchy.vein.title, exact: true }),
    ).toBeVisible();
  });
});
