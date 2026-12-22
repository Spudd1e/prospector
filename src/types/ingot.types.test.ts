import { describe, expect, test } from "bun:test";
import { Elysia, type TSchema } from "elysia";
import {
  IngotCreateInputSchema,
  IngotSourcesInputSchema,
  IngotUpdateInputSchema,
} from "./nodes.types";

// Runs a body through a schema the way a route would, and returns what the handler would receive.
const run = async (schema: TSchema, body: unknown) => {
  const app = new Elysia().post("/", ({ body }) => body, { body: schema });
  const res = await app.handle(
    new Request("http://localhost/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: res.status === 200 ? await res.json() : null };
};
const post = async (schema: TSchema, body: unknown) => (await run(schema, body)).status;

describe("IngotCreateInputSchema", () => {
  test("accepts a title, an optional description and ordered Nugget ids", async () => {
    expect(await post(IngotCreateInputSchema, { title: "Docs", nuggetIds: ["a", "b"] })).toBe(200);
    expect(
      await post(IngotCreateInputSchema, { title: "Docs", description: "x", nuggetIds: [] }),
    ).toBe(200);
  });
  test("rejects a missing or empty title", async () => {
    expect(await post(IngotCreateInputSchema, { nuggetIds: ["a"] })).toBe(422);
    expect(await post(IngotCreateInputSchema, { title: "", nuggetIds: ["a"] })).toBe(422);
  });
  test("rejects the same Nugget twice", async () => {
    expect(await post(IngotCreateInputSchema, { title: "Docs", nuggetIds: ["a", "a"] })).toBe(422);
  });
  test("drops tags before the handler sees them: they are derived from the sources", async () => {
    const { body } = await run(IngotCreateInputSchema, {
      title: "Docs",
      nuggetIds: ["a"],
      tags: ["x"],
    });
    expect(body).toEqual({ title: "Docs", nuggetIds: ["a"] });
  });
});

describe("IngotUpdateInputSchema", () => {
  test("accepts a title and/or description, nothing else", async () => {
    expect(await post(IngotUpdateInputSchema, { title: "New" })).toBe(200);
    expect(await post(IngotUpdateInputSchema, { description: "d" })).toBe(200);
    expect(await post(IngotUpdateInputSchema, { title: "" })).toBe(422);
    // Anything else (tags, a parent) is dropped, so an Ingot can't be given either.
    const { body } = await run(IngotUpdateInputSchema, { title: "T", tags: ["x"], veinId: "v" });
    expect(body).toEqual({ title: "T" });
  });
});

describe("IngotSourcesInputSchema", () => {
  test("takes an ordered list of distinct Nugget ids", async () => {
    expect(await post(IngotSourcesInputSchema, { nuggetIds: ["b", "a"] })).toBe(200);
    expect(await post(IngotSourcesInputSchema, { nuggetIds: ["a", "a"] })).toBe(422);
    expect(await post(IngotSourcesInputSchema, { nuggetIds: "a" })).toBe(422);
  });
});
