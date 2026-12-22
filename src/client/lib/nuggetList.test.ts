import { describe, expect, test } from "bun:test";
import type { NuggetSummary } from "@/types";
import {
  DEFAULT_SORT,
  SORT_STORAGE_KEY,
  loadSort,
  parseSort,
  saveSort,
  sortNuggets,
  visibleNuggets,
} from "./nuggetList";

const n = (id: string, title: string, updatedAt: string, snippet = ""): NuggetSummary => ({
  id,
  title,
  updatedAt,
  snippet,
  tags: [],
});

const list = [
  n("1", "Flux ratios", "2026-12-01T10:00:00Z", "Charge two parts flux"),
  n("2", "assay notes", "2026-12-06T10:00:00Z", "The east seam assays high copper"),
  n("3", "Slag disposal", "2026-12-03T10:00:00Z", "Cool the slag in the trough"),
];

describe("sortNuggets", () => {
  test("by updated date, newest first", () => {
    expect(sortNuggets(list, "updated").map((x) => x.id)).toEqual(["2", "3", "1"]);
  });

  test("by title, ignoring case", () => {
    expect(sortNuggets(list, "title").map((x) => x.id)).toEqual(["2", "1", "3"]);
  });

  test("doesn't change the input and is stable for equal keys", () => {
    const before = list.map((x) => x.id);
    const same = [n("b", "Same", "2026-12-01T00:00:00Z"), n("a", "Same", "2026-12-01T00:00:00Z")];
    expect(sortNuggets(same, "updated").map((x) => x.id)).toEqual(["a", "b"]);
    sortNuggets(list, "title");
    expect(list.map((x) => x.id)).toEqual(before);
  });
});

describe("visibleNuggets", () => {
  test("keeps the matches, then sorts", () => {
    expect(visibleNuggets(list, new Set(["1", "3"]), "title").map((x) => x.id)).toEqual(["1", "3"]);
    expect(visibleNuggets(list, new Set(["1", "3"]), "updated").map((x) => x.id)).toEqual(["3", "1"]);
    expect(visibleNuggets(list, new Set(), "title")).toEqual([]);
  });

  test("shows everything with no filter", () => {
    expect(visibleNuggets(list, null, "title").map((x) => x.id)).toEqual(["2", "1", "3"]);
  });
});

describe("remembered sort", () => {
  const store = (initial: Record<string, string> = {}) => {
    const data = { ...initial };
    return {
      data,
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => {
        data[k] = v;
      },
    };
  };

  test("parseSort falls back to recently updated", () => {
    expect(parseSort("title")).toBe("title");
    expect(parseSort("oldest")).toBe(DEFAULT_SORT);
    expect(parseSort(null)).toBe(DEFAULT_SORT);
  });

  test("round-trips through storage", () => {
    const s = store();
    expect(loadSort(s)).toBe(DEFAULT_SORT);
    saveSort("title", s);
    expect(s.data[SORT_STORAGE_KEY]).toBe("title");
    expect(loadSort(s)).toBe("title");
  });

  test("blocked storage neither throws nor breaks loading", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadSort(blocked)).toBe(DEFAULT_SORT);
    expect(() => saveSort("title", blocked)).not.toThrow();
  });
});
