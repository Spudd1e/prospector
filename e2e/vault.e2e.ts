import type { Page } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-137: the Vault page lists Ingots; they are renamed and deleted there. The test database is
// shared, so each test looks only at the cards with its own unique titles.
test.describe("Vault", () => {
  const card = (page: Page, title: string) =>
    page.getByRole("main").getByRole("article").filter({ hasText: title });

  test("lists Ingots with description, source count and the union of their tags", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { vein, nugget } = hierarchy;
    const other = await api.createNugget(vein.id, uniqueTitle("Other"), "", ["b", "c"]);
    // `nugget` has no tags; add one through the API so the union has something to merge.
    await page.request.patch(`/api/nuggets/${nugget.id}`, { data: { tags: ["a", "b"] } });
    const ingot = await api.createIngot([nugget.id, other.id], uniqueTitle("Docs"), "All of it");
    await page.goto(routes.vault());

    const c = card(page, ingot.title);
    await expect(c.getByRole("heading", { level: 2 })).toHaveText(ingot.title);
    await expect(c).toContainText("All of it");
    await expect(c).toContainText("2 sources");
    await expect(c.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
      "a",
      "b",
      "c",
    ]);
  });

  test("renames an Ingot and changes its description without a reload", async ({
    page,
    api,
    hierarchy,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id], uniqueTitle("Old"));
    const renamed = uniqueTitle("Renamed ingot");
    await page.goto(routes.vault());

    await card(page, ingot.title)
      .getByRole("button", { name: `Details for ${ingot.title}` })
      .click();
    const dialog = page.getByRole("dialog", { name: "Ingot details" });
    await dialog.getByLabel("Title").fill(renamed);
    await dialog.getByLabel("Description").fill("Now described");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect(dialog).toBeHidden();
    await expect(card(page, renamed)).toContainText("Now described");
    await expect(card(page, ingot.title)).toHaveCount(0);
  });

  test("deleting an Ingot sends it to the Trash and leaves its Nuggets", async ({
    page,
    api,
    hierarchy,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id]);
    await page.goto(routes.vault());

    await card(page, ingot.title)
      .getByRole("button", { name: `Details for ${ingot.title}` })
      .click();
    const dialog = page.getByRole("dialog", { name: "Ingot details" });
    await dialog.getByRole("button", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Confirm delete" }).click();

    await expect(card(page, ingot.title)).toHaveCount(0);
    const nuggetRes = await page.request.get(`/api/nuggets/${hierarchy.nugget.id}`);
    expect(nuggetRes.status()).toBe(200);
    const trash = await (await page.request.get("/api/trash")).json();
    expect(
      trash.some((e: { id: string; kind: string }) => e.id === ingot.id && e.kind === "ingot"),
    ).toBe(true);
  });

  test("an empty Vault says Ingots are made by smelting", async ({ page }) => {
    // The shared database may hold other tests' Ingots, so answer the list with none.
    await page.route("**/api/ingots", (route) => route.fulfill({ json: [] }));
    await page.goto(routes.vault());
    await expect(page.getByRole("heading", { name: "The Vault is empty" })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("smelting Nuggets");
  });

  test("a failed load is an error with Try again", async ({ page, api, hierarchy }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id]);
    let fail = true;
    await page.route("**/api/ingots", (route) =>
      fail ? route.fulfill({ status: 500, json: { error: "x" } }) : route.continue(),
    );
    await page.goto(routes.vault());
    const main = page.getByRole("main"); // the sidebar section shows its own error too
    await expect(main.getByRole("alert")).toContainText("The Vault could not be loaded.");
    fail = false;
    await main.getByRole("button", { name: "Try again" }).click();
    await expect(card(page, ingot.title)).toBeVisible();
  });
});
