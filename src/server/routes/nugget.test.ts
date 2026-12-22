import { beforeEach, describe, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

let veinId: string;

const body = () => ({ title: "N", content: "body", tags: ["x"], veinId });

beforeEach(async () => {
  await resetDb();
  const shaft = await (
    await request("POST", "/api/shafts", { title: "S" })
  ).json();
  const vein = await (
    await request("POST", "/api/veins", { title: "V", shaftId: shaft.id })
  ).json();
  veinId = vein.id;
});

describe("/api/nuggets", () => {
  test("POST creates a nugget with 201", async () => {
    const res = await request("POST", "/api/nuggets", body());
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ ...body(), kind: "nugget" });
  });

  test.each([
    ["empty title", { title: "" }],
    ["non-array tags", { tags: "x" }],
    ["missing veinId", { veinId: undefined }],
  ])("POST rejects %s with 422", async (_, override) => {
    const res = await request("POST", "/api/nuggets", {
      ...body(),
      ...override,
    });
    expect(res.status).toBe(422);
  });

  test("POST and PATCH save tags normalised and without repeats", async () => {
    const created = await (
      await request("POST", "/api/nuggets", { ...body(), tags: ["API Design", "api-design", " "] })
    ).json();
    expect(created.tags).toEqual(["api-design"]);

    const updated = await (
      await request("PATCH", `/api/nuggets/${created.id}`, { tags: [" Auth ", "AUTH"] })
    ).json();
    expect(updated.tags).toEqual(["auth"]);
  });

  test("POST and PATCH reject a tag containing a comma with 422", async () => {
    const bad = await request("POST", "/api/nuggets", { ...body(), tags: ["a,b"] });
    expect(bad.status).toBe(422);

    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    const patched = await request("PATCH", `/api/nuggets/${nugget.id}`, { tags: ["a,b"] });
    expect(patched.status).toBe(422);
  });

  test("GET /:id returns the nugget or 404", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    const res = await request("GET", `/api/nuggets/${nugget.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(nugget);

    const missing = await request("GET", "/api/nuggets/missing");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Nugget Not Found" });
  });

  test("POST with an unknown veinId returns 400", async () => {
    const res = await request("POST", "/api/nuggets", {
      ...body(),
      veinId: "missing",
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'No vein with id "missing"' });
  });

  test("PATCH /:id updates fields and moves the nugget", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    const shaft = await (await request("POST", "/api/shafts", { title: "S2" })).json();
    const other = await (
      await request("POST", "/api/veins", { title: "V2", shaftId: shaft.id })
    ).json();

    const res = await request("PATCH", `/api/nuggets/${nugget.id}`, {
      content: "edited",
      veinId: other.id,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: nugget.id,
      title: "N",
      content: "edited",
      veinId: other.id,
    });
    const moved = await (await request("GET", `/api/veins/${other.id}/nuggets`)).json();
    expect(moved.map((n: { id: string }) => n.id)).toEqual([nugget.id]);
  });

  test("PATCH /:id returns 404, 400 or 422 for bad requests", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();

    const missing = await request("PATCH", "/api/nuggets/missing", { title: "X" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Nugget Not Found" });

    const unknownVein = await request("PATCH", `/api/nuggets/${nugget.id}`, {
      veinId: "missing",
    });
    expect(unknownVein.status).toBe(400);
    expect(await unknownVein.json()).toEqual({ error: 'No vein with id "missing"' });

    const badTags = await request("PATCH", `/api/nuggets/${nugget.id}`, { tags: "x" });
    expect(badTags.status).toBe(422);
  });

  test("DELETE /:id returns 204, then the nugget reads as missing", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();

    const res = await request("DELETE", `/api/nuggets/${nugget.id}`);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect((await request("GET", `/api/nuggets/${nugget.id}`)).status).toBe(404);
    expect(await (await request("GET", `/api/veins/${veinId}/nuggets`)).json()).toEqual([]);
  });

  test("DELETE /:id returns 404 for a missing or already-deleted nugget", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    await request("DELETE", `/api/nuggets/${nugget.id}`);

    for (const id of ["missing", nugget.id]) {
      const res = await request("DELETE", `/api/nuggets/${id}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Nugget Not Found" });
    }
  });

  test("POST and PATCH into a trashed vein return 400", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    const shaft = await (await request("POST", "/api/shafts", { title: "S2" })).json();
    const trashed = await (
      await request("POST", "/api/veins", { title: "Gone", shaftId: shaft.id })
    ).json();
    await request("DELETE", `/api/veins/${trashed.id}`);

    const created = await request("POST", "/api/nuggets", { ...body(), veinId: trashed.id });
    expect(created.status).toBe(400);
    const moved = await request("PATCH", `/api/nuggets/${nugget.id}`, { veinId: trashed.id });
    expect(moved.status).toBe(400);
  });

  test("PATCH on a trashed nugget is 404 even with a bad veinId", async () => {
    const nugget = await (await request("POST", "/api/nuggets", body())).json();
    await request("DELETE", `/api/nuggets/${nugget.id}`);

    const res = await request("PATCH", `/api/nuggets/${nugget.id}`, { veinId: "missing" });
    expect(res.status).toBe(404);
  });
});
