import { test, expect } from "./support/fixtures";

test("Settings shows the version a host supplies, and none otherwise", async ({ page }) => {
  const open = async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Settings" }).click();
    return page.getByRole("dialog", { name: "Settings" });
  };

  const web = await open();
  await expect(web.getByRole("button", { name: "Done" })).toBeVisible();
  await expect(web.getByText(/^Version /)).toHaveCount(0);

  await page.addInitScript(() => {
    window.PROSPECTOR_VERSION = "1.2.3 (abc1234)";
  });
  await expect((await open()).getByText("Version 1.2.3 (abc1234)")).toBeVisible();
});
