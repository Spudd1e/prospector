import { beforeEach, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

beforeEach(resetDb);

const post = async (path: string, body: object) =>
  (await request("POST", path, body)).json();

test("GET /api/tags lists each tag on a live Nugget once, alphabetically", async () => {
  const shaft = await post("/api/shafts", { title: "S" });
  const vein = await post("/api/veins", { title: "V", shaftId: shaft.id });
  const nugget = (tags: string[]) =>
    post("/api/nuggets", { title: "N", content: "", veinId: vein.id, tags });
  await nugget(["zinc", "auth"]);
  await nugget(["Auth", "backend"]);
  const trashed = await nugget(["auth", "only-in-trash"]);
  await request("DELETE", `/api/nuggets/${trashed.id}`);

  const res = await request("GET", "/api/tags");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(["auth", "backend", "zinc"]);
});
