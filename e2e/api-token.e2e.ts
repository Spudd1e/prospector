import type { Page } from "@playwright/test";

import { test, expect } from "./support/fixtures";

// The e2e server has no API_TOKEN, so these check only what the client sends.
async function firstApiHeaders(page: Page) {
  const request = page.waitForRequest("**/api/**");
  await page.goto("/");
  return (await request).allHeaders();
}

test("sends the access token the page supplies", async ({ page }) => {
  await page.addInitScript(() => {
    window.PROSPECTOR_API_TOKEN = "e2e-token";
  });

  expect((await firstApiHeaders(page)).authorization).toBe("Bearer e2e-token");
});

test("sends no Authorization header without a token", async ({ page }) => {
  expect(await firstApiHeaders(page)).not.toHaveProperty("authorization");
});
