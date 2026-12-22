import { describe, expect, test } from "bun:test";
import { normalizeTag, normalizeTags } from "./tags";

describe("normalizeTag", () => {
  test.each([
    ["API Design", "api-design"],
    ["  Auth  ", "auth"],
    ["api   design", "api-design"],
    ["api - design", "api-design"],
    ["already-hyphenated", "already-hyphenated"],
    ["   ", ""],
  ])("%p becomes %p", (input, expected) => {
    expect(normalizeTag(input)).toBe(expected);
  });
});

test("normalizeTags drops empty and repeated tags, keeping order", () => {
  expect(normalizeTags(["B", "a", " ", "b", "A "])).toEqual(["b", "a"]);
});
