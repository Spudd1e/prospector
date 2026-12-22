import { describe, expect, test } from "bun:test";
import { filterForPath, parseFilter } from "./sidebarFilter";

describe("parseFilter", () => {
  test("reads a stored filter and falls back to all", () => {
    expect(parseFilter("nuggets")).toBe("nuggets");
    expect(parseFilter("ingots")).toBe("ingots");
    for (const raw of [null, "", "shafts", '"ingots"']) expect(parseFilter(raw)).toBe("all");
  });
});

describe("filterForPath", () => {
  test("switches to all when the opened page would be hidden", () => {
    for (const path of ["/vault", "/vault/i1"]) {
      expect(filterForPath("nuggets", path)).toBe("all");
    }
    for (const path of ["/shafts/s1", "/shafts/s1/veins/v1", "/shafts/s1/veins/v1/nuggets/n1"]) {
      expect(filterForPath("ingots", path)).toBe("all");
    }
  });
  test("keeps the filter for pages it shows and pages that are neither", () => {
    expect(filterForPath("nuggets", "/shafts/s1")).toBe("nuggets");
    expect(filterForPath("ingots", "/vault/i1")).toBe("ingots");
    for (const path of ["/", "/home", "/tags", "/smelt"]) {
      expect(filterForPath("nuggets", path)).toBe("nuggets");
      expect(filterForPath("ingots", path)).toBe("ingots");
    }
  });
});
