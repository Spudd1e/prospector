import { test, expect } from "./support/fixtures";

// The same-origin default needs no test of its own: every other spec depends on it.
test("calls the API at the runtime value when one is supplied", async ({ page }) => {
  await page.addInitScript(() => {
    window.PROSPECTOR_API_URL = "http://api.example.test";
  });
  // Answered here: nothing listens at that address, and real cross-origin calls need CORS (PRSP-36).
  await page.route("http://api.example.test/**", (route) => route.abort());

  const request = page.waitForRequest("http://api.example.test/api/**");
  await page.goto("/");

  expect((await request).url()).toContain("http://api.example.test/api/");
});
