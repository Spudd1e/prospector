import { expect, test } from "bun:test";
import { hasUnsavedChanges } from "./nuggetDraft";

const saved = { title: "T", tags: ["a"], shaftId: "s", veinId: "v" };
const draft = { ...saved, tagQuery: "" };

test("an untouched draft has nothing to lose", () => {
  expect(hasUnsavedChanges(draft, saved)).toBe(false);
});

test("typed text matching a chosen tag is not a change", () => {
  expect(hasUnsavedChanges({ ...draft, tagQuery: " A " }, saved)).toBe(false);
});

test.each([
  ["title", { title: "U" }],
  ["an added tag", { tags: ["a", "b"] }],
  ["a swapped tag", { tags: ["b"] }],
  ["typed tag text", { tagQuery: "b" }],
  ["another Shaft", { shaftId: "s2", veinId: "" }],
  ["another Vein", { veinId: "v2" }],
])("%s counts as unsaved", (_, change) => {
  expect(hasUnsavedChanges({ ...draft, ...change }, saved)).toBe(true);
});
