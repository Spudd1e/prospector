import { describe, expect, test } from "bun:test";
import { planBackspace, planSpace, planStar } from "./emphasisPairs";

describe("planStar", () => {
  test("first star pairs when typed at the end or before whitespace", () => {
    expect(planStar("", "")).toEqual({ kind: "insert", text: "**", cursor: 1 });
    expect(planStar("hi ", " there")).toEqual({ kind: "insert", text: "**", cursor: 1 });
  });

  test("second star expands `*|*` to `**|**`", () => {
    expect(planStar("*", "*")).toEqual({ kind: "insert", text: "**", cursor: 1 });
  });

  test("a run typed against a word is plain typing (b**o**ld, 2**3)", () => {
    expect(planStar("b*", "")).toBeNull();
    expect(planStar("o*", "")).toBeNull();
    expect(planStar("é*", "")).toBeNull();
  });

  test("deeper runs and escapes are left to the default", () => {
    expect(planStar("**", "**")).toBeNull();
    expect(planStar("\\", "")).toBeNull();
  });

  test("a star at a closing star steps over it", () => {
    expect(planStar("bold", "**")).toEqual({ kind: "skip" });
    expect(planStar("bold*", "*")).toEqual({ kind: "skip" });
  });

  test("a star before an opening star is typed normally", () => {
    expect(planStar("foo ", "*bar*")).toBeNull();
    expect(planStar("", "*bar*")).toBeNull();
  });

  test("no pairing inside words", () => {
    expect(planStar("2", "3")).toBeNull();
    expect(planStar("2", "")).toBeNull();
  });
});

describe("planSpace", () => {
  test("a space in an empty `*|*` takes the closer back (bullets, `a * b`)", () => {
    expect(planSpace("*", "*")).toBe(true);
    expect(planSpace("a *", "*")).toBe(true);
  });

  test("other spaces are untouched", () => {
    expect(planSpace("**", "**")).toBe(false);
    expect(planSpace("bold", "**")).toBe(false);
    expect(planSpace("*", "")).toBe(false);
  });
});

describe("planBackspace", () => {
  test("removes an empty `**|**` as a pair", () => {
    expect(planBackspace("**", "**")).toBe(2);
  });

  test("removes an empty `*|*` as a pair", () => {
    expect(planBackspace("a *", "* b")).toBe(1);
  });

  test("does nothing special otherwise", () => {
    expect(planBackspace("bold*", "")).toBe(0);
    expect(planBackspace("*", "x")).toBe(0);
  });

  test("a `*|*` typed inside a word is not a pair", () => {
    expect(planBackspace("2*", "*3")).toBe(0);
  });
});
