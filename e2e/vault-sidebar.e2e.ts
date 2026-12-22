import type { Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-144: the Vault section of the sidebar and the Ingot breadcrumb. The shared test database
// holds other tests' Ingots, so each test looks only at its own unique titles.
test.describe("Vault in the sidebar and breadcrumb", () => {
  const section = (page: Page) => page.getByRole("region", { name: "Vault" });
  const crumbs = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });

  test("lists the Ingots, opens one and highlights it", async ({ page, api, hierarchy }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Sidebar ingot"));
    await page.goto(routes.home());

    const link = section(page).getByRole("link", { name: ingot.title, exact: true });
    await expect(link).toBeVisible();
    await expect(link).not.toHaveAttribute("aria-current", "page");

    await link.click();
    await expect(page).toHaveURL(routes.ingot(ingot.id));
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ingot.title);
  });

  test("the Vault heading opens the Vault page", async ({ page }) => {
    await page.goto(routes.home());
    await section(page).getByRole("link", { name: "Vault", exact: true }).click();
    await expect(page).toHaveURL(routes.vault());
    await expect(section(page).getByRole("link", { name: "Vault", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("the breadcrumb reads Prospector > Vault, then the Ingot", async ({
    page,
    api,
    hierarchy,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Crumb ingot"));

    await page.goto(routes.vault());
    await expect(crumbs(page).getByRole("link", { name: "Prospector" })).toBeVisible();
    await expect(crumbs(page).getByText("Vault")).toHaveAttribute("aria-current", "page");
    // The mine's Shaft switcher is not part of the Vault trail.
    await expect(crumbs(page).getByLabel("Switch shaft")).toHaveCount(0);

    await page.goto(routes.ingot(ingot.id));
    await expect(crumbs(page).getByRole("link", { name: "Vault" })).toHaveAttribute(
      "href",
      "/vault",
    );
    await expect(crumbs(page).getByText(ingot.title)).toHaveAttribute("aria-current", "page");

    await crumbs(page).getByRole("link", { name: "Vault" }).click();
    await expect(page).toHaveURL(routes.vault());
  });

  test("follows a rename and a delete made on the Vault page without a reload", async ({
    page,
    api,
    hierarchy,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Old name"));
    const renamed = uniqueTitle("New name");
    await page.goto(routes.vault());
    await expect(section(page).getByRole("link", { name: ingot.title, exact: true })).toBeVisible();

    await page.getByRole("button", { name: `Details for ${ingot.title}` }).click();
    const dialog = page.getByRole("dialog", { name: "Ingot details" });
    await dialog.getByLabel("Title").fill(renamed);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(section(page).getByRole("link", { name: renamed, exact: true })).toBeVisible();
    await expect(section(page).getByRole("link", { name: ingot.title, exact: true })).toHaveCount(
      0,
    );

    await page.getByRole("button", { name: `Details for ${renamed}` }).click();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Confirm delete" }).click();
    await expect(section(page).getByRole("link", { name: renamed, exact: true })).toHaveCount(0);
  });

  test("a failed load says so and retries", async ({ page, api, hierarchy }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Retry ingot"));
    let fail = true;
    await page.route("**/api/ingots", (route) =>
      fail ? route.fulfill({ status: 500, json: { error: "x" } }) : route.continue(),
    );
    await page.goto(routes.home());
    await expect(section(page).getByRole("alert")).toContainText("The Vault could not be loaded.");
    fail = false;
    await section(page).getByRole("button", { name: "Try again" }).click();
    await expect(section(page).getByRole("link", { name: ingot.title, exact: true })).toBeVisible();
  });
});
