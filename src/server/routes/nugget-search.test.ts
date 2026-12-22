import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { NuggetPage } from "@/types";
import { db } from "../db/drivers/sqlite/client";
import { nuggets } from "../db/drivers/sqlite/schema";
import { request, resetDb } from "../test/helpers";

const post = async (path: string, body: object) => (await request("POST", path, body)).json();

let shaft: { id: string };
let here: { id: string };
let there: { id: string };
let day: number;

beforeEach(async () => {
  await resetDb();
  day = 0;
  shaft = await post("/api/shafts", { title: "Mine" });
  here = await post("/api/veins", { title: "Here", shaftId: shaft.id });
  there = await post("/api/veins", { title: "There", shaftId: shaft.id });
});

// Each call is "updated" a day after the one before, so the order is certain.
async function nugget(veinId: string, title: string, content = "", tags: string[] = []) {
  const created = await post("/api/nuggets", { title, content, tags, veinId });
  const updatedAt = new Date(Date.UTC(2026, 0, ++day)).toISOString();
  await db.update(nuggets).set({ updatedAt }).where(eq(nuggets.id, created.id));
  return created as { id: string };
}

const search = async (params: Record<string, string> = {}): Promise<NuggetPage> => {
  const res = await request("GET", `/api/nuggets?${new URLSearchParams(params)}`);
  expect(res.status).toBe(200);
  return res.json();
};
const titles = (page: NuggetPage) => page.items.map((n) => n.title);

describe("GET /api/nuggets", () => {
  test("lists every Vein, newest first, with locations and no content", async () => {
    await nugget(here.id, "old", "body");
    await nugget(there.id, "new");
    const page = await search();
    expect(titles(page)).toEqual(["new", "old"]);
    expect(page).toMatchObject({ total: 2, nextCursor: null });
    expect(page.items[1]).toMatchObject({
      veinId: here.id,
      veinTitle: "Here",
      shaftId: shaft.id,
      shaftTitle: "Mine",
      snippet: "body",
    });
    expect(page.items[1]).not.toHaveProperty("content");
  });

  test("searches title and the whole content", async () => {
    await nugget(here.id, "Deep", `${"filler ".repeat(1000)}Éclair`);
    await nugget(here.id, "Other", "nothing");
    expect(titles(await search({ q: "deep éclair" }))).toEqual(["Deep"]);
  });

  test("limits to a Vein, or puts the current Vein first", async () => {
    await nugget(here.id, "here-old");
    await nugget(there.id, "there");
    await nugget(here.id, "here-new");
    await nugget(there.id, "there-new");
    expect(titles(await search({ veinId: here.id }))).toEqual(["here-new", "here-old"]);
    expect(titles(await search({ currentVeinId: here.id }))).toEqual([
      "here-new",
      "here-old",
      "there-new",
      "there",
    ]);
    expect((await search({ veinId: "" })).total).toBe(4);
    expect(await search({ veinId: "unknown" })).toMatchObject({ items: [], total: 0 });
    expect((await search({ currentVeinId: "unknown" })).total).toBe(4);
  });

  test("needs all the tags, normalised as on save", async () => {
    await nugget(here.id, "both", "", ["api design", "auth"]);
    await nugget(here.id, "one", "", ["auth"]);
    expect(titles(await search({ tags: "API Design,auth" }))).toEqual(["both"]);
  });

  test("leaves out anything in the Trash", async () => {
    const gone = await nugget(here.id, "gone");
    await nugget(there.id, "in a trashed Vein");
    await nugget(here.id, "kept");
    await request("DELETE", `/api/nuggets/${gone.id}`);
    await request("DELETE", `/api/veins/${there.id}`);
    const page = await search();
    expect(titles(page)).toEqual(["kept"]);
    expect(page.total).toBe(1);
  });

  test("batches of 20; changes between requests don't skip or repeat untouched Nuggets", async () => {
    const made: { id: string }[] = [];
    for (let i = 1; i <= 25; i++) made.push(await nugget(here.id, `n${i}`));
    const first = await search();
    expect(first.items).toHaveLength(20);
    expect(first.total).toBe(25);

    // One already shown is deleted, the cursor's own row is edited, and a new one appears.
    await request("DELETE", `/api/nuggets/${made[24]!.id}`);
    await request("PATCH", `/api/nuggets/${made[5]!.id}`, { content: "edited" });
    await nugget(here.id, "newest");

    const second = await search({ cursor: first.nextCursor! });
    expect(titles(second)).toEqual(["n5", "n4", "n3", "n2", "n1"]);
    expect(second.nextCursor).toBeNull();
  });

  test("all=true returns every match at once", async () => {
    for (let i = 1; i <= 21; i++) await nugget(here.id, `n${i}`);
    const page = await search({ all: "true" });
    expect(page.items).toHaveLength(21);
    expect(page.nextCursor).toBeNull();

    const { nextCursor } = await search();
    const ignored = await search({ all: "true", cursor: nextCursor! });
    expect(ignored.items).toHaveLength(21);
  });

  test("the next batch carries on from the current Vein into the others", async () => {
    await nugget(there.id, "other");
    for (let i = 1; i <= 21; i++) await nugget(here.id, `n${i}`);
    const first = await search({ currentVeinId: here.id });
    const second = await search({ currentVeinId: here.id, cursor: first.nextCursor! });
    expect(titles(second)).toEqual(["n1", "other"]);

    const reused = await request("GET", `/api/nuggets?cursor=${first.nextCursor}`);
    expect(reused.status).toBe(400);
  });

  test("a made-up cursor is 400", async () => {
    const res = await request("GET", "/api/nuggets?cursor=nope");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid cursor" });
  });
});
