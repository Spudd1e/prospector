import { beforeEach, describe, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

const post = async (path: string, body: unknown) => (await request("POST", path, body)).json();

let shaft: { id: string; title: string };
let vein: { id: string; title: string };
let nugget: { id: string; title: string };

beforeEach(async () => {
  await resetDb();
  shaft = await post("/api/shafts", { title: "S" });
  vein = await post("/api/veins", { title: "V", shaftId: shaft.id });
  nugget = await post("/api/nuggets", { title: "N", content: "", tags: [], veinId: vein.id });
});

describe("/api/trash", () => {
  test("GET lists what was deleted, with where it was and what went with it", async () => {
    await request("DELETE", `/api/veins/${vein.id}`);

    const res = await request("GET", "/api/trash");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      {
        id: vein.id,
        kind: "vein",
        title: "V",
        deletedAt: expect.any(String),
        ancestors: [{ id: shaft.id, kind: "shaft", title: "S" }],
        descendantCount: 1,
      },
    ]);
  });

  test("POST /:id/restore brings the record and its children back", async () => {
    await request("DELETE", `/api/veins/${vein.id}`);

    const res = await request("POST", `/api/trash/${vein.id}/restore`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(vein);
    expect((await request("GET", `/api/nuggets/${nugget.id}`)).status).toBe(200);
    expect(await (await request("GET", "/api/trash")).json()).toEqual([]);
  });

  test("POST /:id/restore returns 404 for anything that isn't a deleted record", async () => {
    await request("DELETE", `/api/shafts/${shaft.id}`);

    for (const id of ["missing", vein.id]) {
      const res = await request("POST", `/api/trash/${id}/restore`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not in the Trash" });
    }
  });

  test("POST /:id/restore returns 409 while the parent is in the Trash", async () => {
    await request("DELETE", `/api/nuggets/${nugget.id}`);
    await request("DELETE", `/api/veins/${vein.id}`);

    const res = await request("POST", `/api/trash/${nugget.id}/restore`);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: `Its vein "${vein.id}" is in the Trash; restore that first`,
    });
  });

  test("DELETE /:id purges permanently: 204, then nothing to restore", async () => {
    await request("DELETE", `/api/veins/${vein.id}`);

    const res = await request("DELETE", `/api/trash/${vein.id}`);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(await (await request("GET", "/api/trash")).json()).toEqual([]);
    expect((await request("POST", `/api/trash/${vein.id}/restore`)).status).toBe(404);
  });

  test("DELETE /:id returns 404 for a live or missing record, leaving it alone", async () => {
    for (const id of ["missing", vein.id]) {
      const res = await request("DELETE", `/api/trash/${id}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not in the Trash" });
    }
    expect((await request("GET", `/api/veins/${vein.id}`)).status).toBe(200);
  });
});
