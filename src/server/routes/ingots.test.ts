import { beforeEach, describe, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

let veinId: string;

const json = async (res: Response) => res.json();
const nugget = async (title: string, tags: string[] = []) =>
  json(await request("POST", "/api/nuggets", { title, content: `${title} text`, tags, veinId }));
const smelt = async (nuggetIds: string[], title = "Docs") =>
  json(await request("POST", "/api/ingots", { title, nuggetIds }));

beforeEach(async () => {
  await resetDb();
  const shaft = await json(await request("POST", "/api/shafts", { title: "S" }));
  veinId = (await json(await request("POST", "/api/veins", { title: "V", shaftId: shaft.id }))).id;
});

describe("/api/ingots", () => {
  test("POST smelts Nuggets into an Ingot with 201, in the given order", async () => {
    const [a, b] = [await nugget("A"), await nugget("B")];
    const res = await request("POST", "/api/ingots", {
      title: "Docs",
      description: "All",
      nuggetIds: [b.id, a.id],
    });
    expect(res.status).toBe(201);
    const ingot = await res.json();
    expect(ingot).toMatchObject({ title: "Docs", description: "All", kind: "ingot" });
    expect(ingot.sources.map((s: { nuggetId: string }) => s.nuggetId)).toEqual([b.id, a.id]);
  });

  test("POST rejects a bad body with 422 and an unknown or trashed Nugget with 400", async () => {
    const a = await nugget("A");
    for (const bad of [
      { nuggetIds: [a.id] },
      { title: "", nuggetIds: [a.id] },
      { title: "T", nuggetIds: [a.id, a.id] },
      { title: "T" },
    ]) {
      expect((await request("POST", "/api/ingots", bad)).status).toBe(422);
    }
    const unknown = await request("POST", "/api/ingots", { title: "T", nuggetIds: ["nope"] });
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'No Nugget with id "nope"' });

    await request("DELETE", `/api/nuggets/${a.id}`);
    expect((await smeltRaw([a.id])).status).toBe(400);
    expect((await request("GET", "/api/ingots")).status).toBe(200);
    expect(await json(await request("GET", "/api/ingots"))).toEqual([]);
  });

  test("GET /:id returns resolved sources and the union of their tags, or 404", async () => {
    const a = await nugget("A", ["x", "y"]);
    const b = await nugget("B", ["y", "z"]);
    const ingot = await smelt([a.id, b.id]);
    const res = await request("GET", `/api/ingots/${ingot.id}`);
    expect(res.status).toBe(200);
    const read = await res.json();
    expect(read.tags).toEqual(["x", "y", "z"]);
    expect(read.sources).toMatchObject([
      { nuggetId: a.id, state: "live", title: "A", content: "A text", veinId },
      { nuggetId: b.id, state: "live", title: "B", content: "B text" },
    ]);

    // Editing a Nugget shows in the Ingot on the next read.
    await request("PATCH", `/api/nuggets/${b.id}`, { content: "changed", tags: ["q"] });
    const again = await json(await request("GET", `/api/ingots/${ingot.id}`));
    expect(again.sources[1].content).toBe("changed");
    expect(again.tags).toEqual(["x", "y", "q"]);

    const missing = await request("GET", "/api/ingots/missing");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Ingot Not Found" });
  });

  test("a trashed source comes back as a placeholder without content, and returns on restore", async () => {
    const a = await nugget("A", ["x"]);
    const ingot = await smelt([a.id]);
    await request("DELETE", `/api/nuggets/${a.id}`);
    const read = await json(await request("GET", `/api/ingots/${ingot.id}`));
    expect(read.sources).toEqual([{ nuggetId: a.id, position: 0, state: "trashed" }]);
    expect(read.tags).toEqual([]);

    await request("POST", `/api/trash/${a.id}/restore`);
    const back = await json(await request("GET", `/api/ingots/${ingot.id}`));
    expect(back.sources[0]).toMatchObject({ state: "live", content: "A text" });
    expect(back.tags).toEqual(["x"]);
  });

  test("GET / lists the Vault with source counts and tags but no sources", async () => {
    const a = await nugget("A", ["x"]);
    await smelt([a.id], "One");
    await smelt([], "Two");
    const list = await json(await request("GET", "/api/ingots"));
    expect(list.map((i: { title: string }) => i.title).sort()).toEqual(["One", "Two"]);
    const one = list.find((i: { title: string }) => i.title === "One");
    expect(one).toMatchObject({ sourceCount: 1, tags: ["x"] });
    expect(one.sources).toBeUndefined();
  });

  test("PATCH renames, and 404s on a missing Ingot; tags and a parent are not accepted", async () => {
    const ingot = await smelt([]);
    const res = await request("PATCH", `/api/ingots/${ingot.id}`, {
      title: "New",
      description: "d",
      tags: ["nope"],
      veinId,
    });
    expect(res.status).toBe(200);
    const updated = await res.json();
    expect(updated).toMatchObject({ title: "New", description: "d", tags: [] });
    expect(updated.veinId).toBeUndefined();
    expect((await request("PATCH", "/api/ingots/missing", { title: "x" })).status).toBe(404);
    expect((await request("PATCH", `/api/ingots/${ingot.id}`, { title: "" })).status).toBe(422);
  });

  test("PUT /:id/sources resmelts: reorders, adds and removes", async () => {
    const [a, b, c] = [await nugget("A"), await nugget("B"), await nugget("C")];
    const ingot = await smelt([a.id, b.id]);
    const res = await request("PUT", `/api/ingots/${ingot.id}/sources`, {
      nuggetIds: [c.id, b.id],
    });
    expect(res.status).toBe(200);
    expect((await res.json()).sources.map((s: { nuggetId: string }) => s.nuggetId)).toEqual([
      c.id,
      b.id,
    ]);

    expect(
      (await request("PUT", `/api/ingots/${ingot.id}/sources`, { nuggetIds: ["nope"] })).status,
    ).toBe(400);
    expect(
      (await request("PUT", `/api/ingots/${ingot.id}/sources`, { nuggetIds: [a.id, a.id] })).status,
    ).toBe(422);
    expect((await request("PUT", "/api/ingots/missing/sources", { nuggetIds: [] })).status).toBe(
      404,
    );
    const kept = await json(await request("GET", `/api/ingots/${ingot.id}`));
    expect(kept.sources.map((s: { nuggetId: string }) => s.nuggetId)).toEqual([c.id, b.id]);
  });

  test("PUT keeps a trashed source that is already there, so it can come back on restore", async () => {
    const [a, b] = [await nugget("A"), await nugget("B")];
    const ingot = await smelt([a.id, b.id]);
    await request("DELETE", `/api/nuggets/${a.id}`);
    const res = await request("PUT", `/api/ingots/${ingot.id}/sources`, {
      nuggetIds: [b.id, a.id],
    });
    expect(res.status).toBe(200);
    expect((await res.json()).sources.map((s: { state: string }) => s.state)).toEqual([
      "live",
      "trashed",
    ]);
  });

  test("DELETE moves the Ingot to the Trash; the Nuggets stay", async () => {
    const a = await nugget("A");
    const ingot = await smelt([a.id]);
    expect((await request("DELETE", `/api/ingots/${ingot.id}`)).status).toBe(204);
    expect((await request("GET", `/api/ingots/${ingot.id}`)).status).toBe(404);
    expect((await request("DELETE", `/api/ingots/${ingot.id}`)).status).toBe(404);
    expect((await request("GET", `/api/nuggets/${a.id}`)).status).toBe(200);
  });
});

describe("GET /api/nuggets/:id/ingots", () => {
  test("lists the live Ingots a Nugget is in", async () => {
    const a = await nugget("A");
    const b = await nugget("B");
    const one = await smelt([a.id], "One");
    const two = await smelt([a.id, b.id], "Two");
    const gone = await smelt([a.id], "Gone");
    await request("DELETE", `/api/ingots/${gone.id}`);

    const inA = await json(await request("GET", `/api/nuggets/${a.id}/ingots`));
    expect(inA).toEqual([
      { id: one.id, title: "One" },
      { id: two.id, title: "Two" },
    ]);
    expect(await json(await request("GET", `/api/nuggets/${b.id}/ingots`))).toEqual([
      { id: two.id, title: "Two" },
    ]);
    expect((await request("GET", "/api/nuggets/missing/ingots")).status).toBe(404);
  });
});

describe("Ingots in the Trash", () => {
  test("a deleted Ingot is its own Trash entry and can be restored", async () => {
    const a = await nugget("A", ["x"]);
    const ingot = await smelt([a.id], "Docs");
    await request("DELETE", `/api/ingots/${ingot.id}`);

    const entries = await json(await request("GET", "/api/trash"));
    expect(entries).toEqual([
      expect.objectContaining({
        id: ingot.id,
        kind: "ingot",
        title: "Docs",
        ancestors: [],
        descendantCount: 0,
      }),
    ]);

    const res = await request("POST", `/api/trash/${ingot.id}/restore`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: ingot.id, kind: "ingot", tags: ["x"] });
    expect((await request("GET", `/api/ingots/${ingot.id}`)).status).toBe(200);
    expect(await json(await request("GET", "/api/trash"))).toEqual([]);
  });

  test("purging an Ingot removes it for good and leaves the Nuggets", async () => {
    const a = await nugget("A");
    const ingot = await smelt([a.id]);
    await request("DELETE", `/api/ingots/${ingot.id}`);
    expect((await request("DELETE", `/api/trash/${ingot.id}`)).status).toBe(204);
    expect((await request("POST", `/api/trash/${ingot.id}/restore`)).status).toBe(404);
    expect((await request("GET", `/api/nuggets/${a.id}`)).status).toBe(200);
    expect(await json(await request("GET", `/api/nuggets/${a.id}/ingots`))).toEqual([]);
  });
});

const smeltRaw = (nuggetIds: string[]) =>
  request("POST", "/api/ingots", { title: "Docs", nuggetIds });
