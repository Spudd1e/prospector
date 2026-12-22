import { describe, expect, test } from "bun:test";
import { parseBreadcrumbPath, parseVaultPath } from "./breadcrumbPath";

describe("parseBreadcrumbPath", () => {
  test("root and home have no levels", () => {
    const empty = { shaftId: null, veinId: null, nuggetId: null };
    expect(parseBreadcrumbPath("/")).toEqual(empty);
    expect(parseBreadcrumbPath("/home")).toEqual(empty);
  });

  test("shaft level", () => {
    expect(parseBreadcrumbPath("/shafts/s1")).toEqual({
      shaftId: "s1",
      veinId: null,
      nuggetId: null,
    });
  });

  test("vein level, tolerating a trailing slash", () => {
    expect(parseBreadcrumbPath("/shafts/s1/veins/v1/")).toEqual({
      shaftId: "s1",
      veinId: "v1",
      nuggetId: null,
    });
  });

  test("nugget level", () => {
    expect(parseBreadcrumbPath("/shafts/s1/veins/v1/nuggets/n1")).toEqual({
      shaftId: "s1",
      veinId: "v1",
      nuggetId: "n1",
    });
  });

  test("ignores deeper segments missing their ID or parent", () => {
    expect(parseBreadcrumbPath("/shafts/s1/veins")).toEqual({
      shaftId: "s1",
      veinId: null,
      nuggetId: null,
    });
    expect(parseBreadcrumbPath("/other/x/veins/v1")).toEqual({
      shaftId: null,
      veinId: null,
      nuggetId: null,
    });
  });

  test("decodes encoded IDs", () => {
    expect(parseBreadcrumbPath("/shafts/a%20b").shaftId).toBe("a b");
    expect(parseBreadcrumbPath("/shafts/bad%E0").shaftId).toBe("bad%E0");
  });
});

describe("parseVaultPath", () => {
  test("the Vault and one Ingot", () => {
    expect(parseVaultPath("/vault")).toEqual({ inVault: true, ingotId: null });
    expect(parseVaultPath("/vault/")).toEqual({ inVault: true, ingotId: null });
    expect(parseVaultPath("/vault/i%201")).toEqual({ inVault: true, ingotId: "i 1" });
  });

  test("anything else is outside the Vault", () => {
    for (const path of ["/", "/home", "/shafts/s1", "/shafts/s1/veins/vault"]) {
      expect(parseVaultPath(path)).toEqual({ inVault: false, ingotId: null });
    }
  });
});
