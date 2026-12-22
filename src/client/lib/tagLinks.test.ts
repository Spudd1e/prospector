import { expect, test } from "bun:test";
import { addTagPath, tagPath, tagsFromParams } from "./tagLinks";

test("a path round-trips its tags, including characters that need escaping", () => {
  const tags = ["c#", "q&a", "pkm"];
  const params = new URL(tagPath(tags), "http://x").searchParams;
  expect(tagsFromParams(params)).toEqual(tags);
});

test("tags typed into the address are normalised and not repeated", () => {
  expect(tagsFromParams(new URLSearchParams("tag=PKM&tag=pkm&tag="))).toEqual(["pkm"]);
});

test("a comma in the address separates tags", () => {
  expect(tagsFromParams(new URLSearchParams("tag=Red,blue&tag=red"))).toEqual(["red", "blue"]);
});

test("addTagPath adds once", () => {
  expect(addTagPath(["a"], "b")).toBe("/tags?tag=a&tag=b");
  expect(addTagPath(["a"], "a")).toBe("/tags?tag=a");
  expect(tagPath([])).toBe("/tags");
});
