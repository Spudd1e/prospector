import { describe, expect, test } from "bun:test";
import {
  DEFAULT_WIDTH,
  MAX_WIDTH,
  MIN_WIDTH,
  clampWidth,
  parseExpanded,
  parseLayout,
  widthForKey,
} from "./sidebarLayout";

describe("clampWidth", () => {
  test("keeps the width within the limits", () => {
    expect(clampWidth(100)).toBe(MIN_WIDTH);
    expect(clampWidth(900)).toBe(MAX_WIDTH);
    expect(clampWidth(300.4)).toBe(300);
  });
});

describe("parseLayout", () => {
  test("reads a stored layout and clamps the width", () => {
    expect(parseLayout('{"width":320,"collapsed":true}')).toEqual({
      width: 320,
      collapsed: true,
    });
    expect(parseLayout('{"width":9999,"collapsed":false}').width).toBe(MAX_WIDTH);
  });
  test("falls back to the defaults for missing or bad values", () => {
    const defaults = { width: DEFAULT_WIDTH, collapsed: false };
    for (const raw of [null, "", "not json", "null", "42", '{"width":"wide","collapsed":"yes"}']) {
      expect(parseLayout(raw)).toEqual(defaults);
    }
  });
});

describe("parseExpanded", () => {
  test("keeps only string keys", () => {
    expect([...parseExpanded('["shaft:1",3,"vein:2"]')]).toEqual(["shaft:1", "vein:2"]);
  });
  test("falls back to empty", () => {
    for (const raw of [null, "oops", '{"a":1}']) expect(parseExpanded(raw).size).toBe(0);
  });
});

describe("widthForKey", () => {
  test("arrows resize within the limits; other keys do nothing", () => {
    expect(widthForKey(300, "ArrowRight")).toBe(316);
    expect(widthForKey(300, "ArrowLeft")).toBe(284);
    expect(widthForKey(MIN_WIDTH, "ArrowLeft")).toBe(MIN_WIDTH);
    expect(widthForKey(MAX_WIDTH, "ArrowRight")).toBe(MAX_WIDTH);
    expect(widthForKey(300, "a")).toBeNull();
  });
});
