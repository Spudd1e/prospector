import { describe, expect, test } from "bun:test";
import { addTags, splitTyped, tagOptions } from "./tagPicker";

const known = ["api-design", "auth", "design"];
const names = (chosen: string[], query: string) =>
  tagOptions(known, chosen, query).map((o) => (o.isNew ? `+${o.tag}` : o.tag));

describe("tagOptions", () => {
  test("offers every unchosen tag for an empty query", () => {
    expect(names(["auth"], "")).toEqual(["api-design", "design"]);
  });

  test("filters by the normalised text and offers to create it", () => {
    expect(names([], "Des")).toEqual(["api-design", "design", "+des"]);
  });

  test("puts an exact match first and doesn't offer to create it", () => {
    expect(names([], "design")).toEqual(["design", "api-design"]);
  });

  test("doesn't offer to create a tag already chosen", () => {
    expect(names(["auth"], "AUTH")).toEqual([]);
  });
});

test("addTags normalises and skips repeats", () => {
  expect(addTags(["auth"], ["Auth", "New Tag", ""])).toEqual(["auth", "new-tag"]);
});

test("splitTyped ends a tag at each comma", () => {
  expect(splitTyped("a,b,c")).toEqual({ done: ["a", "b"], rest: "c" });
  expect(splitTyped("abc")).toEqual({ done: [], rest: "abc" });
});
