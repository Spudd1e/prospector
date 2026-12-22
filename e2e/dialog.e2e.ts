import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-116: the shared Dialog (Radix). The Shaft dialog stands in for all three, which use
// the same component.
test.describe("Shared dialog", () => {
  test.beforeEach(async ({ page, shaftList }) => {
    await page.goto(routes.home());
    await shaftList.newButton.click();
    await expect(shaftList.createDialog).toBeVisible();
  });

  test("is labelled by its title and takes focus", async ({ shaftList }) => {
    // getByRole matched the dialog by its accessible name ("New shaft").
    await expect(shaftList.createTitleInput).toBeFocused();
  });

  test("closes on Escape and returns focus to the button that opened it", async ({
    page,
    shaftList,
  }) => {
    await page.keyboard.press("Escape");
    await expect(shaftList.createDialog).toBeHidden();
    await expect(shaftList.newButton).toBeFocused();
  });

  test("closes when the backdrop is clicked", async ({ page, shaftList }) => {
    await page.mouse.click(5, 5);
    await expect(shaftList.createDialog).toBeHidden();
  });

  test("closes from the close button", async ({ shaftList }) => {
    await shaftList.createDialog.getByRole("button", { name: "Close" }).click();
    await expect(shaftList.createDialog).toBeHidden();
  });

  test("keeps keyboard focus inside while open", async ({ page, shaftList }) => {
    await shaftList.createTitleInput.fill("x");
    // Title, Cancel, Create, Close: tabbing past the last stop must wrap, not leave the dialog.
    for (let i = 0; i < 9; i++) await page.keyboard.press("Tab");
    await expect(shaftList.createDialog.locator(":focus")).toHaveCount(1);
  });
});
