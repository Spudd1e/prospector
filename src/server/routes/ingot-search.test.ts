import { beforeEach, expect, test } from "bun:test";
import type { IngotSearchPage } from "@/types";
import { request, resetDb } from "../test/helpers";

beforeEach(resetDb);

const post = async (path: string, body: object) => (await request("POST", path, body)).json();
const search = async (query: string): Promise<IngotSearchPage> =>
  (await request("GET", `/api/ingots/search?${query}`)).json();

async function nuggets(...tagLists: string[][]): Promise<string[]> {
  const shaft = await post("/api/shafts", { title: "S" });
  const vein = await post("/api/veins", { title: "V", shaftId: shaft.id });
  const ids: string[] = [];
  for (const tags of tagLists) {
    ids.push((await post("/api/nuggets", { title: "N", content: "", tags, veinId: vein.id })).id);
  }
  return ids;
}

test("matches on the combined tags of the sources, leaving out the Trash", async () => {
  const [auth, design] = await nuggets(["auth"], ["design"]);
  const smelt = (title: string, nuggetIds: string[]) => post("/api/ingots", { title, nuggetIds });
  await smelt("both", [auth!, design!]);
  await smelt("one", [auth!]);
  const trashed = await smelt("trashed", [auth!, design!]);
  await request("DELETE", `/api/ingots/${trashed.id}`);

  const page = await search("tags=Auth,design");
  expect(page.items.map((i) => i.title)).toEqual(["both"]);
  expect(page).toMatchObject({ total: 1, nextCursor: null });
  expect(page.items[0]).toMatchObject({ sourceCount: 2, tags: ["auth", "design"] });
});

test("returns 20 at a time with a cursor for the rest", async () => {
  const [id] = await nuggets(["x"]);
  for (let i = 0; i < 21; i++) await post("/api/ingots", { title: `i${i}`, nuggetIds: [id] });

  const first = await search("tags=x");
  expect(first.items).toHaveLength(20);
  expect(first.total).toBe(21);
  const second = await search(`tags=x&cursor=${first.nextCursor}`);
  expect(second.items).toHaveLength(1);
  expect(second.nextCursor).toBeNull();
  expect(first.items.map((i) => i.id)).not.toContain(second.items[0]!.id);
});
