import { beforeEach, describe, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

let shaftId: string;

const createShaft = async (title: string) =>
  (await (await request("POST", "/api/shafts", { title })).json()).id as string;

const createVein = async (title: string, sid = shaftId) =>
  (await request("POST", "/api/veins", { title, shaftId: sid })).json();

const titles = (list: { title: string }[]) => list.map((v) => v.title).sort();

beforeEach(async () => {
  await resetDb();
  shaftId = await createShaft("S");
});

describe("/api/veins", () => {
  test("POST creates a vein with 201", async () => {
    const res = await request("POST", "/api/veins", { title: "V", shaftId });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      title: "V",
      shaftId,
      kind: "vein",
    });
  });

  test("POST rejects an empty title or missing shaftId", async () => {
    const empty = await request("POST", "/api/veins", { title: "", shaftId });
    expect(empty.status).toBe(422);
    const noShaft = await request("POST", "/api/veins", { title: "V" });
    expect(noShaft.status).toBe(422);
  });

  test("GET without shaftId lists all veins", async () => {
    const other = await createShaft("O");
    await createVein("A");
    await createVein("B", other);
    const res = await request("GET", "/api/veins");
    expect(res.status).toBe(200);
    expect(titles(await res.json())).toEqual(["A", "B"]);
  });

  test("GET with shaftId filters to that shaft", async () => {
    const other = await createShaft("O");
    await createVein("A");
    await createVein("B", other);
    const res = await request("GET", `/api/veins?shaftId=${shaftId}`);
    expect(res.status).toBe(200);
    expect(titles(await res.json())).toEqual(["A"]);
  });

  test("GET /:id returns the vein or 404", async () => {
    const vein = await createVein("A");
    const res = await request("GET", `/api/veins/${vein.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(vein);

    const missing = await request("GET", "/api/veins/missing");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Vein Not Found" });
  });

  test("GET /:id/nuggets lists the vein's nuggets", async () => {
    const vein = await createVein("A");
    const empty = await request("GET", `/api/veins/${vein.id}/nuggets`);
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual([]);

    const nugget = await (
      await request("POST", "/api/nuggets", {
        title: "N",
        content: "# Hello\n\nthere",
        tags: ["t"],
        veinId: vein.id,
      })
    ).json();
    const res = await request("GET", `/api/veins/${vein.id}/nuggets`);
    expect(await res.json()).toEqual([
      { id: nugget.id, title: "N", tags: ["t"], updatedAt: nugget.updatedAt, snippet: "Hello there" },
    ]);
  });

  test("GET /:id/nuggets returns 404 for an unknown vein", async () => {
    const res = await request("GET", "/api/veins/missing/nuggets");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Vein Not Found" });
  });

  test("POST with an unknown shaftId returns 400", async () => {
    const res = await request("POST", "/api/veins", {
      title: "V",
      shaftId: "missing",
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'No shaft with id "missing"' });
  });

  test("PATCH /:id renames and moves the vein", async () => {
    const other = await createShaft("O");
    const vein = await createVein("A");

    const res = await request("PATCH", `/api/veins/${vein.id}`, {
      title: "Moved",
      shaftId: other,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: vein.id, title: "Moved", shaftId: other });
    const list = await (await request("GET", `/api/veins?shaftId=${other}`)).json();
    expect(titles(list)).toEqual(["Moved"]);
  });

  test("PATCH /:id ignores id, kind, createdAt and unknown fields", async () => {
    const vein = await createVein("A");

    const res = await request("PATCH", `/api/veins/${vein.id}`, {
      id: "hijacked",
      kind: "nugget",
      createdAt: "1970-01-01T00:00:00.000Z",
      bogus: true,
    });

    expect(res.status).toBe(200);
    const stored = await (await request("GET", `/api/veins/${vein.id}`)).json();
    expect({ ...stored, updatedAt: vein.updatedAt }).toEqual(vein);
  });

  test("PATCH /:id with an empty body only touches updatedAt; no body is 422", async () => {
    const vein = await createVein("A");

    const empty = await request("PATCH", `/api/veins/${vein.id}`, {});
    expect(empty.status).toBe(200);
    expect({ ...(await empty.json()), updatedAt: vein.updatedAt }).toEqual(vein);

    const noBody = await request("PATCH", `/api/veins/${vein.id}`);
    expect(noBody.status).toBe(422);
  });

  test("PATCH /:id for a missing vein is 404 even with an unknown shaftId", async () => {
    const res = await request("PATCH", "/api/veins/missing", { shaftId: "missing" });
    expect(res.status).toBe(404);
  });

  test("PATCH /:id returns 404, 400 or 422 for bad requests", async () => {
    const vein = await createVein("A");

    const missing = await request("PATCH", "/api/veins/missing", { title: "X" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Vein Not Found" });

    const unknownShaft = await request("PATCH", `/api/veins/${vein.id}`, {
      shaftId: "missing",
    });
    expect(unknownShaft.status).toBe(400);
    expect(await unknownShaft.json()).toEqual({ error: 'No shaft with id "missing"' });

    const empty = await request("PATCH", `/api/veins/${vein.id}`, { title: "" });
    expect(empty.status).toBe(422);
  });

  test("DELETE /:id returns 204, then the vein reads as missing", async () => {
    const vein = await createVein("A");

    const res = await request("DELETE", `/api/veins/${vein.id}`);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect((await request("GET", `/api/veins/${vein.id}`)).status).toBe(404);
    expect((await request("GET", `/api/veins/${vein.id}/nuggets`)).status).toBe(404);
    expect((await request("PATCH", `/api/veins/${vein.id}`, { title: "X" })).status).toBe(404);
    expect(await (await request("GET", `/api/veins?shaftId=${shaftId}`)).json()).toEqual([]);
  });

  test("PATCH /:id into a trashed shaft is 400; a trashed vein with a bad shaft is 404", async () => {
    const vein = await createVein("A");
    const gone = await createShaft("Gone");
    await request("DELETE", `/api/shafts/${gone}`);

    const intoTrash = await request("PATCH", `/api/veins/${vein.id}`, { shaftId: gone });
    expect(intoTrash.status).toBe(400);

    await request("DELETE", `/api/veins/${vein.id}`);
    const trashedTarget = await request("PATCH", `/api/veins/${vein.id}`, { shaftId: "missing" });
    expect(trashedTarget.status).toBe(404);
  });

  test("DELETE /:id returns 404 for a missing or already-deleted vein", async () => {
    const vein = await createVein("A");
    await request("DELETE", `/api/veins/${vein.id}`);

    for (const id of ["missing", vein.id]) {
      const res = await request("DELETE", `/api/veins/${id}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Vein Not Found" });
    }
  });
});
