import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";
import { waitForApi } from "./support/api";

// PRSP-15: top-down breadcrumb depth tracker.
test.describe("Breadcrumb tracker", () => {
  test.describe("renders the current depth with titles", () => {
    test("home shows only the root and shaft prompt", async ({
      page,
      breadcrumb,
    }) => {
      await page.goto(routes.home());
      await expect(breadcrumb.homeLink).toBeVisible();
      await expect(breadcrumb.nav).toContainText("Select Shaft...");
      await breadcrumb.expectTrail([]);
    });

    test("shaft level", async ({ page, breadcrumb, hierarchy }) => {
      const { shaft } = hierarchy;
      await page.goto(routes.shaft(shaft.id));
      await breadcrumb.expectTrail([shaft.title]);
    });

    test("vein level", async ({ page, breadcrumb, hierarchy }) => {
      const { shaft, vein } = hierarchy;
      await page.goto(routes.vein(shaft.id, vein.id));
      await breadcrumb.expectTrail([shaft.title, vein.title]);
    });

    test("nugget level", async ({ page, breadcrumb, hierarchy }) => {
      const { shaft, vein, nugget } = hierarchy;
      await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
      await breadcrumb.expectTrail([shaft.title, vein.title, nugget.title]);
    });
  });

  test.describe("segments navigate back up the hierarchy", () => {
    test("nugget -> vein -> shaft -> home", async ({
      page,
      breadcrumb,
      hierarchy,
    }) => {
      const { shaft, vein, nugget } = hierarchy;
      await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));

      await breadcrumb.clickSegment(vein.title);
      await expect(page).toHaveURL(routes.vein(shaft.id, vein.id));
      await breadcrumb.expectTrail([shaft.title, vein.title]);

      await breadcrumb.clickSegment(shaft.title);
      await expect(page).toHaveURL(routes.shaft(shaft.id));
      await breadcrumb.expectTrail([shaft.title]);

      await breadcrumb.homeLink.click();
      await expect(page).toHaveURL(routes.home());
      await breadcrumb.expectTrail([]);
    });
  });

  test("shaft switcher navigates to the chosen shaft", async ({
    page,
    breadcrumb,
    api,
    hierarchy,
  }) => {
    const { shaft, vein } = hierarchy;
    const other = await api.createShaft();
    await page.goto(routes.vein(shaft.id, vein.id));

    await breadcrumb.switchShaft(other.title);
    await expect(page).toHaveURL(routes.shaft(other.id));
    await breadcrumb.expectTrail([other.title]);
  });

  test("vein switcher navigates to another vein in the same shaft", async ({
    page,
    breadcrumb,
    api,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createVein(shaft.id);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));

    await breadcrumb.switchVein(other.title);
    await expect(page).toHaveURL(routes.vein(shaft.id, other.id));
    await breadcrumb.expectTrail([shaft.title, other.title]);
  });

  test("nugget switcher navigates to another nugget in the same vein", async ({
    page,
    breadcrumb,
    api,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createNugget(vein.id);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));

    await breadcrumb.switchNugget(other.title);
    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, other.id));
    await breadcrumb.expectTrail([shaft.title, vein.title, other.title]);
  });

  test("switching shaft from a nugget drops the deeper segments", async ({
    page,
    breadcrumb,
    api,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createShaft();
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await breadcrumb.expectTrail([shaft.title, vein.title, nugget.title]);

    await breadcrumb.switchShaft(other.title);
    await expect(page).toHaveURL(routes.shaft(other.id));
    await breadcrumb.expectTrail([other.title]);
    await expect(breadcrumb.nav).not.toContainText(vein.title);
    await expect(breadcrumb.nav).not.toContainText(nugget.title);
  });

  // PRSP-258: the id is only for an unknown segment, never a stand-in while a title loads.
  test("never shows a raw id while the titles load, on first load or navigating", async ({
    page,
    breadcrumb,
    sidebar,
    api,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    const other = await api.createNugget(vein.id);

    // Holds the matching responses until release() is called.
    const held: Array<() => void> = [];
    const hold = async (glob: string) => {
      await page.route(glob, async (route) => {
        await new Promise<void>((resolve) => held.push(resolve));
        await route.fallback();
      });
    };
    const release = () => held.splice(0).forEach((resolve) => resolve());

    await hold("**/api/shafts");
    await hold(`**/api/veins/${vein.id}`);
    await hold(`**/api/nuggets/${nugget.id}`);
    const pending = Promise.all([
      page.waitForRequest((r) => new URL(r.url()).pathname === "/api/shafts"),
      page.waitForRequest((r) => new URL(r.url()).pathname === `/api/veins/${vein.id}`),
      page.waitForRequest((r) => new URL(r.url()).pathname === `/api/nuggets/${nugget.id}`),
    ]);
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id), { waitUntil: "commit" });
    await pending;
    for (const id of [shaft.id, vein.id, nugget.id]) {
      await expect(breadcrumb.nav).not.toContainText(id);
    }
    release();
    await breadcrumb.expectTrail([shaft.title, vein.title, nugget.title]);

    // Navigating to another Nugget: neither its id nor the previous title shows meanwhile.
    await hold(`**/api/nuggets/${other.id}`);
    const otherRequest = page.waitForRequest(
      (r) => new URL(r.url()).pathname === `/api/nuggets/${other.id}`,
    );
    await sidebar.row(other.title).click();
    await otherRequest;
    await expect(breadcrumb.nav).not.toContainText(other.id);
    await expect(breadcrumb.nav).not.toContainText(nugget.title);
    release();
    await breadcrumb.expectTrail([shaft.title, vein.title, other.title]);
  });

  // The id is shown while loading too, so wait for the 404 before asserting.
  test.describe("unknown ids fall back to the id", () => {
    test("shaft", async ({ page, breadcrumb }) => {
      // The title comes from the shaft list, so wait for it to load.
      const list = waitForApi(page, "/shafts");
      await page.goto(routes.shaft("missing-shaft"));
      await list;
      await breadcrumb.expectTrail(["missing-shaft"]);
    });

    test("vein", async ({ page, breadcrumb, hierarchy }) => {
      const { shaft } = hierarchy;
      const notFound = waitForApi(page, "/veins/missing-vein");
      await page.goto(routes.vein(shaft.id, "missing-vein"));
      expect((await notFound).status()).toBe(404);
      await breadcrumb.expectTrail([shaft.title, "missing-vein"]);
    });

    test("nugget", async ({ page, breadcrumb, hierarchy }) => {
      const { shaft, vein } = hierarchy;
      const notFound = waitForApi(page, "/nuggets/missing-nugget");
      await page.goto(routes.nugget(shaft.id, vein.id, "missing-nugget"));
      expect((await notFound).status()).toBe(404);
      await breadcrumb.expectTrail([shaft.title, vein.title, "missing-nugget"]);
    });
  });
});
