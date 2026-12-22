import { beforeEach, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

const linkTo = (id: string) => `[x](/shafts/s/veins/v/nuggets/${id})`;
let shaftId: string;
let veinId: string;

const post = async (path: string, body: unknown) => (await request("POST", path, body)).json();
const nugget = (title: string, content = "") =>
  post("/api/nuggets", { title, content, tags: [], veinId });
const get = (id: string) => request("GET", `/api/nuggets/${id}/links`);

beforeEach(async () => {
  await resetDb();
  shaftId = (await post("/api/shafts", { title: "S" })).id;
  veinId = (await post("/api/veins", { title: "V", shaftId })).id;
});

test("GET /api/nuggets/:id/links returns both directions", async () => {
  const target = await nugget("Target");
  const source = await nugget("Source", linkTo(target.id));
  const path = { veinId, shaftId };

  expect(await (await get(source.id)).json()).toEqual({
    outgoing: [{ id: target.id, state: "live", title: "Target", ...path }],
    incoming: [],
  });
  expect(await (await get(target.id)).json()).toEqual({
    outgoing: [],
    incoming: [{ id: source.id, title: "Source", ...path }],
  });
});

test("GET /api/nuggets/:id/links is 404 for an unknown or trashed Nugget", async () => {
  expect((await get("nope")).status).toBe(404);

  const trashed = await nugget("N");
  await request("DELETE", `/api/nuggets/${trashed.id}`);
  expect((await get(trashed.id)).status).toBe(404);
});
