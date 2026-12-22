import { describe, expect, test } from "bun:test";
import { planHeadingTyping } from "./headingLevel";

describe("planHeadingTyping", () => {
  // `## Hello`: the marker and its space end at offset 3.
  const line = "## Hello";

  test("typing before the hidden marker is redirected after it", () => {
    expect(planHeadingTyping(line, 3, 0, "x")).toEqual({ kind: "insert", at: 3 });
    expect(planHeadingTyping(line, 3, 2, "#")).toEqual({ kind: "insert", at: 3 });
  });

  test("hashes then a space replace the heading level", () => {
    expect(planHeadingTyping("## ###Hello", 3, 6, " ")).toEqual({
      kind: "replace-level",
      level: 3,
    });
    expect(planHeadingTyping("## #Hello", 3, 4, " ")).toEqual({
      kind: "replace-level",
      level: 1,
    });
  });

  test("ordinary typing in the text is left alone", () => {
    expect(planHeadingTyping(line, 3, 5, "x")).toBeNull();
    expect(planHeadingTyping(line, 3, 5, " ")).toBeNull();
    expect(planHeadingTyping(line, 3, 3, "#")).toBeNull();
  });

  test("more than six hashes is not a level", () => {
    expect(planHeadingTyping("## #######Hello", 3, 10, " ")).toBeNull();
  });
});
