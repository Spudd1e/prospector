import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-117: the Settings modal with the theme dropdown.
test.describe("Settings", () => {
  test.beforeEach(async ({ page }) => {
    // A dark device, so a hand-picked Plain light differs from what Match device shows.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(routes.home());
  });

  test("opens from the header and closes with Escape, returning focus", async ({ page }) => {
    const settings = page.getByRole("button", { name: "Settings" });
    await settings.click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
    await expect(settings).toBeFocused();
  });

  test("choosing a theme restyles the page now and after a reload", async ({ page }) => {
    await expect(page.locator("html")).toHaveClass(/palette-plain-dark/);

    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await dialog.getByRole("combobox", { name: "Theme" }).click();
    await page.getByRole("option", { name: "Plain light" }).click();

    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(243, 244, 246)");

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);

    // The dropdown shows the stored theme.
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(
      page.getByRole("dialog", { name: "Settings" }).getByRole("combobox", { name: "Theme" }),
    ).toHaveText(/Plain light/);
  });

  // PRSP-215
  test("Match device is the default, listed first, and can be picked again", async ({ page }) => {
    await page.getByRole("button", { name: "Settings" }).click();
    const theme = page.getByRole("dialog", { name: "Settings" }).getByRole("combobox", { name: "Theme" });
    await expect(theme).toHaveText(/Match device/);
    await theme.click();
    await expect(page.getByRole("option").first()).toHaveText("Match device");

    await page.getByRole("option", { name: "Forge" }).click();
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveClass(/palette-forge/);

    await theme.click();
    await page.getByRole("option", { name: "Match device" }).click();
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);

    await page.reload();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/palette-plain-dark/);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(theme).toHaveText(/Match device/);
  });

  // PRSP-196
  test("with storage blocked, a chosen theme applies for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get: () => {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/palette-plain-dark/);

    await page.getByRole("button", { name: "Settings" }).click();
    const theme = page.getByRole("dialog", { name: "Settings" }).getByRole("combobox", { name: "Theme" });
    await theme.click();
    await page.getByRole("option", { name: "Plain light" }).click();
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);

    // Reopening the modal still shows the choice.
    await page.getByRole("button", { name: "Done" }).click();
    await expect(theme).toBeHidden();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(theme).toHaveText(/Plain light/);
  });

  test("Escape closes the theme list first, then the modal", async ({ page }) => {
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await dialog.getByRole("combobox", { name: "Theme" }).click();
    await expect(page.getByRole("option", { name: "Forge" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("option", { name: "Forge" })).toBeHidden();
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
