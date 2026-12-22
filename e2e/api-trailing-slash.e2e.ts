import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-25: /api paths with a trailing slash returned the SPA's index.html.
// Only the real Bun.serve routing shows this, so it is tested here rather than
// with a route test.
test.describe("API routing vs the SPA catch-all", () => {
  test("a trailing slash on an API path still returns JSON", async ({
    request,
    api,
  }) => {
    const shaft = await api.createShaft();

    const res = await request.get("/api/shafts/");

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect(await res.json()).toContainEqual(shaft);
  });

  test("an unknown API path is a 404, not the SPA", async ({ request }) => {
    for (const path of ["/api", "/api/", "/api/no-such-route"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(404);
      expect(res.headers()["content-type"], path).not.toContain("text/html");
      expect(await res.json(), path).toEqual({ error: "Not Found" });
    }
  });

  test("an unsupported method on an API path is a 404, not the SPA", async ({
    request,
  }) => {
    const res = await request.delete("/api/shafts");
    expect(res.status()).toBe(404);
    expect(res.headers()["content-type"]).not.toContain("text/html");
  });

  test("the root and client routes still serve the SPA shell", async ({
    request,
  }) => {
    for (const path of [routes.root(), routes.shaft("any-id")]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-type"], path).toContain("text/html");
      expect(await res.text(), path).toContain('<div id="root">');
    }
  });
});
