import { uniqueTitle } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-138: an Ingot's page shows its sources together, in order, read only.
test.describe("Ingot page", () => {
  test("shows the sources in order with their content, tags and an Open source link", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const first = await api.createNugget(vein.id, uniqueTitle("First"), "Alpha **bold** text", [
      "a",
      "b",
    ]);
    const second = await api.createNugget(vein.id, uniqueTitle("Second"), "Beta body", ["b", "c"]);
    // Smelted in the opposite order to creation, to show the order is the Ingot's own.
    const ingot = await api.createIngot([second.id, first.id], uniqueTitle("Docs"), "Both notes");
    await page.goto(routes.ingot(ingot.id));

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ingot.title);
    await expect(page.getByText("Both notes")).toBeVisible();
    await expect(page.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
      "b",
      "c",
      "a",
    ]); // first seen, in source order
    // Order: the sections' headings, then their text.
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
      second.title,
      first.title,
    ]);
    const sections = page.getByRole("main").getByRole("region");
    await expect(sections.nth(0)).toContainText("Beta body");
    await expect(sections.nth(1)).toContainText("Alpha bold text");

    // Read only: the editor is not editable.
    await expect(sections.nth(0).locator(".cm-content")).toHaveAttribute(
      "contenteditable",
      "false",
    );

    await sections.nth(1).getByRole("link", { name: "Open source" }).click();
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, first.id));
  });

  test("editing a source Nugget shows in the Ingot on the next view", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { nugget } = hierarchy;
    const ingot = await api.createIngot([nugget.id]);
    await page.request.patch(`/api/nuggets/${nugget.id}`, { data: { content: "Fresh words" } });
    await page.goto(routes.ingot(ingot.id));
    await expect(page.getByRole("main").getByRole("region")).toContainText("Fresh words");
  });

  test("a trashed source shows a placeholder, and its content returns on restore", async ({
    page,
    api,
    hierarchy,
  }) => {
    const { vein } = hierarchy;
    const keep = await api.createNugget(vein.id, uniqueTitle("Keep"), "kept text");
    const gone = await api.createNugget(vein.id, uniqueTitle("Gone"), "vanishing text");
    const ingot = await api.createIngot([keep.id, gone.id]);
    await api.deleteNugget(gone.id);
    await page.goto(routes.ingot(ingot.id));

    await expect(page.getByRole("main").getByRole("region")).toHaveCount(1);
    await expect(page.getByText("Nugget deleted")).toBeVisible();
    await expect(page.getByText("vanishing text")).toHaveCount(0);

    await page.request.post(`/api/trash/${gone.id}/restore`);
    await page.reload();
    await expect(page.getByText("Nugget deleted")).toHaveCount(0);
    await expect(page.getByText("vanishing text")).toBeVisible();
  });

  test("a source purged for good shows a missing placeholder", async ({ page, api, hierarchy }) => {
    const { vein } = hierarchy;
    const gone = await api.createNugget(vein.id, uniqueTitle("Gone"), "x");
    const ingot = await api.createIngot([gone.id]);
    await api.deleteNugget(gone.id);
    await page.request.delete(`/api/trash/${gone.id}`);
    await page.goto(routes.ingot(ingot.id));
    await expect(page.getByText("Nugget missing")).toBeVisible();
  });

  test("a Vault card opens its Ingot, and an unknown Ingot says so", async ({
    page,
    api,
    hierarchy,
  }) => {
    const ingot = await api.createIngot([hierarchy.nugget.id]);
    await page.goto(routes.vault());
    await page.getByRole("main").getByRole("link", { name: ingot.title, exact: true }).click();
    await expect(page).toHaveURL(routes.ingot(ingot.id));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ingot.title);

    await page.goto(routes.ingot("missing"));
    await expect(page.getByRole("alert")).toContainText("Ingot not found.");
  });
});
