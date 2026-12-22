import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-111: the Nugget details open as a right-hand flyover. Editing, moving and deleting
// are covered in nugget.e2e.ts; this is the flyover itself.
test.describe("Nugget details flyover", () => {
  test.beforeEach(async ({ page, hierarchy, nuggetPage }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await nuggetPage.detailsButton.click();
    await expect(nuggetPage.dialog).toBeVisible();
  });

  test("is a panel on the right edge, with the created and updated dates", async ({
    page,
    nuggetPage,
  }) => {
    const viewport = page.viewportSize()!;
    // The panel slides in, so wait for it to reach the edge before measuring.
    await expect
      .poll(async () => {
        const b = (await nuggetPage.dialog.boundingBox())!;
        return Math.round(b.x + b.width);
      })
      .toBe(viewport.width);
    const box = (await nuggetPage.dialog.boundingBox())!;
    expect(box.height).toBeCloseTo(viewport.height, 0);
    expect(box.width).toBeLessThan(viewport.width / 2);
    await expect(nuggetPage.dialog).toContainText(/Created .* Updated /);
  });

  test("closes on Escape and returns focus to the Details button", async ({
    page,
    nuggetPage,
  }) => {
    await page.keyboard.press("Escape");
    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.detailsButton).toBeFocused();
  });

  test("closes when the backdrop is clicked", async ({ page, nuggetPage }) => {
    await page.mouse.click(5, 5);
    await expect(nuggetPage.dialog).toBeHidden();
    await expect(nuggetPage.detailsButton).toBeFocused();
  });

  test("closes from the close button and from Cancel", async ({ nuggetPage }) => {
    await nuggetPage.dialog.getByRole("button", { name: "Close" }).click();
    await expect(nuggetPage.dialog).toBeHidden();

    await nuggetPage.detailsButton.click();
    await nuggetPage.dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(nuggetPage.dialog).toBeHidden();
  });
});
