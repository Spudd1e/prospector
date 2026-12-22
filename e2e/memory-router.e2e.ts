import { test, expect } from "./support/fixtures";

// For a host whose page address is no app path, as a bundled /index.html is. The default router
// needs no test of its own: every other spec depends on it.
test("with the in-memory router, opens on Home and navigates without changing the address", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.PROSPECTOR_ROUTER = "memory";
  });
  await page.goto("/index.html");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  const main = page.getByRole("main");
  // Only a matched route renders anything in the page area.
  await expect(main).not.toBeEmpty();

  await sidebar.getByRole("link", { name: "Tags" }).click();
  await expect(main.getByRole("heading", { name: "Tags" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/index.html");
});
