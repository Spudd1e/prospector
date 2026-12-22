import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { db } from "../db/drivers";
import { request, resetDb } from "../test/helpers";

const spies: { mockRestore(): void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});
beforeEach(resetDb);

function failListShafts(error: unknown) {
  const log = spyOn(console, "error").mockImplementation(() => {});
  spies.push(spyOn(db.shafts, "listShafts").mockRejectedValue(error), log);
  return log;
}

describe("API error handling", () => {
  test.each([
    ["a plain Error", new Error("boom: secret_table")],
    // bun:sqlite errors carry their own `code`, which Elysia adopts.
    [
      "a SQLite error with its own code",
      Object.assign(new Error("no such table: secret_table"), { code: "SQLITE_ERROR" }),
    ],
  ])("%s returns a generic 500 and is logged", async (_, thrown) => {
    const log = failListShafts(thrown);

    const res = await request("GET", "/api/shafts");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal Server Error" });
    expect(log).toHaveBeenCalledWith(thrown);
  });

  test("malformed JSON keeps Elysia's 400 parse error", async () => {
    const res = await request("POST", "/api/shafts", undefined, "{not json");
    expect(res.status).toBe(400);
  });

  test("a route's own 404 body is kept", async () => {
    const res = await request("GET", "/api/veins/missing");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Vein Not Found" });
  });
});
