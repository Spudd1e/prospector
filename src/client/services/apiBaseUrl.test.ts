import { describe, expect, test } from "bun:test";
import { resolveApiBaseUrl } from "./apiBaseUrl";

const RUNTIME = "http://runtime.test";
const BUILD = "http://build.test";
const ORIGIN = "http://page.test";

describe("resolveApiBaseUrl", () => {
  test("prefers the runtime value", () => {
    expect(resolveApiBaseUrl(RUNTIME, BUILD, ORIGIN)).toBe(RUNTIME);
  });

  test("then the build variable", () => {
    expect(resolveApiBaseUrl(undefined, BUILD, ORIGIN)).toBe(BUILD);
    expect(resolveApiBaseUrl("", BUILD, ORIGIN)).toBe(BUILD);
  });

  test("then the page's origin", () => {
    expect(resolveApiBaseUrl(undefined, undefined, ORIGIN)).toBe(ORIGIN);
    expect(resolveApiBaseUrl("", "", ORIGIN)).toBe(ORIGIN);
  });
});

test("the API client can be imported outside a browser", async () => {
  expect(typeof window).toBe("undefined");
  expect((await import("./index")).app).toBeDefined();
});
