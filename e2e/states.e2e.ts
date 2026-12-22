import type { Page, Route } from "@playwright/test";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-82: empty, failed and not-found states of the mine views. Failures and the empty mine
// are simulated by intercepting the API, because the test database is shared by every test.
test.describe("Empty, loading and error states", () => {
  // Makes GETs of `pathname` fail until `fix()` is called: `abort` drops the connection
  // (a network failure), otherwise the server answers 500.
  async function failGets(page: Page, pathname: string, how: "500" | "abort" = "500") {
    let failing = true;
    await page.route(
      (url) => url.pathname === pathname,
      (route: Route) => {
        if (!failing || route.request().method() !== "GET") return route.fallback();
        return how === "abort"
          ? route.abort()
          : route.fulfill({ status: 500, json: { error: "boom" } });
      },
    );
    return { fix: () => void (failing = false) };
  }

  test("an empty mine says so and offers to create the first Shaft", async ({ page }) => {
    await page.route(
      (url) => url.pathname === "/api/shafts",
      (route) =>
        route.request().method() === "GET" ? route.fulfill({ json: [] }) : route.fallback(),
    );
    await page.goto(routes.home());
    await expect(page.getByRole("heading", { name: "No Shafts yet" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "New shaft", exact: true })).toBeVisible();
  });

  test("an empty Shaft says so and offers to create a Vein, which then appears", async ({
    page,
    api,
    veinList,
  }) => {
    const shaft = await api.createShaft();
    await page.goto(routes.shaft(shaft.id));
    await expect(page.getByRole("heading", { name: "No Veins in this Shaft yet" })).toBeVisible();

    await veinList.newButton.click();
    await veinList.createTitleInput.fill("First vein");
    await veinList.createDialog.getByRole("button", { name: "Create" }).click();
    await expect(veinList.card("First vein")).toBeVisible();
    await expect(page.getByRole("heading", { name: "No Veins in this Shaft yet" })).toHaveCount(0);
  });

  test("a failed Shaft list shows an error with Try again, not Shaft not found", async ({
    page,
    hierarchy,
  }) => {
    const request = await failGets(page, "/api/shafts");
    await page.goto(routes.shaft(hierarchy.shaft.id));
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/The Shafts could not be loaded/);
    await expect(page.getByText("Shaft not found")).toHaveCount(0);

    request.fix();
    await page.getByRole("main").getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "New vein" })).toBeVisible();
  });

  test("a failed Vein list shows an error with Try again", async ({ page, hierarchy }) => {
    const request = await failGets(page, "/api/veins");
    await page.goto(routes.shaft(hierarchy.shaft.id));
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/The Veins could not be loaded/);

    request.fix();
    await page.getByRole("main").getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("main").getByText(hierarchy.vein.title)).toBeVisible();
  });

  test("a network failure loading a Vein's Nuggets is an error, not Vein not found", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const request = await failGets(page, `/api/veins/${vein.id}/nuggets`, "abort");
    await page.goto(routes.vein(shaft.id, vein.id));
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/This Vein's Nuggets could not be loaded/);
    await expect(page.getByText("Vein not found")).toHaveCount(0);

    request.fix();
    await page.getByRole("main").getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("main").getByRole("link", { name: nugget.title })).toBeVisible();
  });

  test("a failed Nugget load is an error with Try again; an unknown Nugget is still not found", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const request = await failGets(page, `/api/nuggets/${nugget.id}`);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/This Nugget could not be loaded/);
    await expect(page.getByText("Nugget not found")).toHaveCount(0);

    request.fix();
    await page.getByRole("main").getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nugget.title);

    await page.goto(routes.nugget(shaft.id, vein.id, "no-such-nugget"));
    await expect(page.getByRole("main").getByRole("alert").filter({ hasText: "Nugget not found" })).toBeVisible();
  });
});
