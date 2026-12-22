import { describe, expect, test } from "bun:test";
import { THEME_CHOICES, THEME_OPTIONS, paletteClasses, parseThemeChoice } from "./palette";

describe("parseThemeChoice", () => {
  test("keeps known choices", () => {
    for (const choice of ["device", "forge", "plain-dark", "plain-light"] as const) {
      expect(parseThemeChoice(choice)).toBe(choice);
    }
  });

  test("falls back to Match device for unknown or corrupt values", () => {
    for (const value of [null, "steel", '{"x":1}', 42]) {
      expect(parseThemeChoice(value)).toBe("device");
    }
  });
});

describe("THEME_OPTIONS", () => {
  test("offers every choice exactly once, Match device first", () => {
    expect(THEME_OPTIONS.map((o) => o.id)).toEqual([...THEME_CHOICES]);
    expect(THEME_OPTIONS[0]!.id).toBe("device");
  });
});

describe("paletteClasses", () => {
  test("dark palettes also carry the dark class, light does not", () => {
    expect(paletteClasses("forge")).toEqual(["palette-forge", "dark"]);
    expect(paletteClasses("plain-dark")).toEqual(["palette-plain-dark", "dark"]);
    expect(paletteClasses("plain-light")).toEqual(["palette-plain-light"]);
  });
});
