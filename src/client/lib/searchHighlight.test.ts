import { expect, test } from "bun:test";
import { highlightParts } from "./searchHighlight";

// Matched parts in [brackets].
const marked = (text: string, query: string) =>
  highlightParts(text, query)
    .map((p) => (p.match ? `[${p.text}]` : p.text))
    .join("");

test.each([
  ["Ownership rules", "owner", "[Owner]ship rules"],
  ["the Owner's owner", "OWNER", "the [Owner]'s [owner]"],
  ["Café menu", "cafe", "[Café] menu"],
  ["Cafés", "café", "[Café]s"],
  ["cafeteria", "café", "[cafe]teria"],
  // An accent written as its own character stays with its letter.
  ["Cafe\u0301s", "cafe", "[Cafe\u0301]s"],
  // Only the last word matches the start of a word, and nothing matches the middle.
  ["ownership rules", "owner rul", "ownership [rul]es"],
  ["downer", "owner", "downer"],
  ["a-b (c)", "a-b", "[a]-[b] (c)"],
  ["anything", "", "anything"],
  ["anything", "- *", "anything"],
])("%p searched for %p is %p", (text, query, expected) => {
  expect(marked(text, query)).toBe(expected);
});

test("keeps markup as plain text", () => {
  const parts = highlightParts("<img src=x> img", "img");

  expect(parts.map((p) => p.text).join("")).toBe("<img src=x> img");
  expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["img", "img"]);
});
