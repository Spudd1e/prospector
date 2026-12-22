import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// Issue PRSP-114: tokens, palettes, fonts and the stored palette.
const KEY = "prospector.palette";

test.describe("Palettes", () => {
  // PRSP-215
  test("with no theme picked, the page follows the device as it changes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(routes.home());
    await expect(page.locator("html")).toHaveClass(/palette-plain-dark/);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 19, 22)");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });

  test("the page matches the device before the script has run", async ({ page }) => {
    await page.route("**/*", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(routes.home());
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(243, 244, 246)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 19, 22)");
    await expect(page.locator("html")).not.toHaveClass(/palette-/);
  });

  test("Plain light is shown when the device's setting can't be read", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        if (query.includes("prefers-color-scheme")) throw new Error("unreadable");
        return matchMedia(query);
      };
    });
    await page.goto(routes.home());
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);
  });

  test("a stored palette is applied on load", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript((key) => localStorage.setItem(key, "plain-light"), KEY);
    await page.goto(routes.home());
    await expect(page.locator("html")).toHaveClass(/palette-plain-light/);
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(243, 244, 246)");
  });

  test("an unknown stored palette falls back to matching the device", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript((key) => localStorage.setItem(key, "steel"), KEY);
    await page.goto(routes.home());
    await expect(page.locator("html")).toHaveClass(/palette-plain-dark/);
  });

  test("fonts come from the bundle, not a third-party host", async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const external: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.protocol.startsWith("http") && url.origin !== origin) external.push(req.url());
    });
    await page.goto(routes.home());
    // Loading resolves to the matching @font-face rules; none exist if the bundle import is gone.
    const faces = await page.evaluate(async () => (await document.fonts.load('400 16px "IBM Plex Sans"')).length);
    expect(faces).toBeGreaterThan(0);
    await expect(page.locator("body")).toHaveCSS("font-family", /IBM Plex Sans/);
    expect(external).toEqual([]);
  });
});
