import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { searchTerms, toFtsQuery, wordMatcher } from "./search";

test.each([
  ["", "anything", true],
  ["two words", "Words, in two places", true],
  ["two missing", "two", false],
  ["é", "CAFÉ", true],
  ["café", "café", true],
  ["cafe", "CAFÉ", true],
  ["café", "the cafe", true],
  ["cafe", "cafe\u0301", true],
  ["fé", "decaf\u00e9", true],
  ["100%", "100% sure", true],
  ["100%", "1000 sure", false],
  ["a_b", "axb", false],
])("%p against %p is %p", (query, text, expected) => {
  expect(wordMatcher(query)(text)).toBe(expected);
});

test("words may be spread over several texts", () => {
  expect(wordMatcher("title body")("A title", "the body")).toBe(true);
});

test.each([
  ["", null],
  ["   ", null],
  ['- * ( " )', null],
  ["owner", '"owner"*'],
  ["  two   words ", '"two" "words"*'],
  ['say "hi"', '"say" """hi"""*'],
  ["a OR NOT b", '"a" "OR" "NOT" "b"*'],
  ["(rust) -borrow *", '"(rust)" "-borrow"*'],
])("toFtsQuery(%p) is %p", (query, expected) => {
  expect(toFtsQuery(query)).toBe(expected);
});

test("searchTerms treats a NUL as a space", () => {
  expect(searchTerms("a\0b")).toEqual(["a", "b"]);
});

test("FTS5 accepts whatever toFtsQuery builds", () => {
  const sqlite = new Database(":memory:");
  sqlite.run("CREATE VIRTUAL TABLE t USING fts5(body)");
  const match = sqlite.query("SELECT rowid FROM t WHERE t MATCH ?");
  const typed = ['"', '""a', "a-b", "a*", "(a", "a OR", "NOT a", "NEAR(a b)", "body:a", "^a", "a + b", "{a}"];
  for (const text of typed) {
    const query = toFtsQuery(text);
    if (query !== null) expect(() => match.all(query)).not.toThrow();
  }
});
