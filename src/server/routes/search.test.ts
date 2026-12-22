import { beforeEach, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

beforeEach(resetDb);

const post = async (path: string, body: object) =>
  (await request("POST", path, body)).json();

async function seed(count: number) {
  const shaft = await post("/api/shafts", { title: "Rust" });
  const vein = await post("/api/veins", { title: "Basics", shaftId: shaft.id });
  const nuggets = [];
  for (let i = 0; i < count; i++) {
    nuggets.push(
      await post("/api/nuggets", { title: "needle", content: "", veinId: vein.id, tags: [] }),
    );
  }
  return { shaft, vein, nuggets };
}

const search = (query: string) => request("GET", `/api/search${query}`);

test("GET /api/search returns results with where they live", async () => {
  const { shaft, vein, nuggets } = await seed(1);

  const res = await search("?q=need");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    items: [
      {
        kind: "nugget",
        id: nuggets[0].id,
        title: "needle",
        snippet: "",
        shaftId: shaft.id,
        shaftTitle: "Rust",
        veinId: vein.id,
        veinTitle: "Basics",
      },
    ],
  });
});

test.each(["", "?q=", "?q=%20%20"])("a blank query (%p) returns no items", async (query) => {
  await seed(1);

  const res = await search(query);

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ items: [] });
});

test("returns 20 results unless `limit` says otherwise", async () => {
  await seed(22);

  expect((await (await search("?q=needle")).json()).items).toHaveLength(20);
  expect((await (await search("?q=needle&limit=1")).json()).items).toHaveLength(1);
  expect((await (await search("?q=needle&limit=50")).json()).items).toHaveLength(22);
});

test.each(["0", "51", "-1", "1.5", "many"])("a limit of %p is 422", async (limit) => {
  expect((await search(`?q=needle&limit=${limit}`)).status).toBe(422);
});

test("`nuggetTitles` finds only Nuggets with the words in their title", async () => {
  const { vein, nuggets } = await seed(1);
  await post("/api/nuggets", { title: "hay", content: "needle", veinId: vein.id, tags: ["needle"] });
  await post("/api/veins", { title: "needle", shaftId: vein.shaftId });

  const { items } = await (await search("?q=need&nuggetTitles=true")).json();

  expect(items.map((item: { id: string }) => item.id)).toEqual([nuggets[0].id]);
});
