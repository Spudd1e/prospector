import { beforeEach, describe, expect, test } from "bun:test";
import { request, resetDb } from "../test/helpers";

beforeEach(resetDb);

describe("/api/shafts", () => {
  test("GET lists shafts (empty to start)", async () => {
    const res = await request("GET", "/api/shafts");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test("POST creates a shaft with 201, then it appears in the list", async () => {
    const res = await request("POST", "/api/shafts", { title: "Main" });
    expect(res.status).toBe(201);
    const shaft = await res.json();
    expect(shaft).toMatchObject({ title: "Main", kind: "shaft" });

    const list = await (await request("GET", "/api/shafts")).json();
    expect(list).toEqual([shaft]);
  });

  test("POST rejects an empty or missing title", async () => {
    const empty = await request("POST", "/api/shafts", { title: "" });
    expect(empty.status).toBe(422);
    const missing = await request("POST", "/api/shafts", {});
    expect(missing.status).toBe(422);
  });

  test("GET /:id returns the shaft or 404", async () => {
    const shaft = await (await request("POST", "/api/shafts", { title: "Main" })).json();

    const res = await request("GET", `/api/shafts/${shaft.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(shaft);

    const missing = await request("GET", "/api/shafts/missing");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Shaft Not Found" });
  });

  test("PATCH /:id renames the shaft", async () => {
    const shaft = await (await request("POST", "/api/shafts", { title: "Main" })).json();

    const res = await request("PATCH", `/api/shafts/${shaft.id}`, { title: "Renamed" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: shaft.id, title: "Renamed" });
    const stored = await (await request("GET", `/api/shafts/${shaft.id}`)).json();
    expect(stored.title).toBe("Renamed");
  });

  test("PATCH /:id returns 404 for an unknown shaft and 422 for an empty title", async () => {
    const missing = await request("PATCH", "/api/shafts/missing", { title: "X" });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Shaft Not Found" });

    const shaft = await (await request("POST", "/api/shafts", { title: "Main" })).json();
    const empty = await request("PATCH", `/api/shafts/${shaft.id}`, { title: "" });
    expect(empty.status).toBe(422);
  });

  test("DELETE /:id returns 204, then the shaft and its veins are gone", async () => {
    const shaft = await (await request("POST", "/api/shafts", { title: "Main" })).json();
    const vein = await (
      await request("POST", "/api/veins", { title: "V", shaftId: shaft.id })
    ).json();

    const res = await request("DELETE", `/api/shafts/${shaft.id}`);

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect((await request("GET", `/api/shafts/${shaft.id}`)).status).toBe(404);
    expect((await request("GET", `/api/veins/${vein.id}`)).status).toBe(404);
    expect(await (await request("GET", "/api/shafts")).json()).toEqual([]);
    const newVein = await request("POST", "/api/veins", { title: "X", shaftId: shaft.id });
    expect(newVein.status).toBe(400);
  });

  test("DELETE /:id returns 404 for a missing or already-deleted shaft", async () => {
    const shaft = await (await request("POST", "/api/shafts", { title: "Main" })).json();
    await request("DELETE", `/api/shafts/${shaft.id}`);

    for (const id of ["missing", shaft.id]) {
      const res = await request("DELETE", `/api/shafts/${id}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Shaft Not Found" });
    }
  });

  test("an unknown /api path returns a JSON 404", async () => {
    const res = await request("GET", "/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not Found" });
  });
});
