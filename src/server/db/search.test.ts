import { expect, test } from "bun:test";
import { searchRepository, type SearchHit, type SearchIndex } from "./search";

const hit = (id: string, score: number, day = 1): SearchHit => ({
  id,
  title: id,
  content: "",
  score,
  updatedAt: `2026-01-0${day}T00:00:00.000Z`,
});

const index: SearchIndex = {
  shaft: async () => [hit("shaft", 2)],
  vein: async () => [hit("older-vein", 3, 1)],
  nugget: async () => [hit("best", 5), hit("worst", 1)],
  ingot: async () => [hit("newer-ingot", 3, 2)],
};

test("puts an exact title first, then titles with every word, then the rest by score", async () => {
  const titled = (id: string, title: string, score: number) => async () => [{ ...hit(id, score), title }];
  const results = await searchRepository({
    shaft: titled("exact", "Rüst", 1),
    vein: titled("contains", "Learning rust", 2),
    nugget: titled("other", "Memory", 9),
    ingot: titled("prefix", "Rusty tools", 3),
  }).search("rust", { limit: 10 });

  expect(results.map((r) => r.id)).toEqual(["exact", "prefix", "contains", "other"]);
});

test("merges the kinds by score, then newest first, up to the limit", async () => {
  const results = await searchRepository(index).search("x", { limit: 4 });

  expect(results.map((r) => [r.kind, r.id])).toEqual([
    ["nugget", "best"],
    ["ingot", "newer-ingot"],
    ["vein", "older-vein"],
    ["shaft", "shaft"],
  ]);
});
