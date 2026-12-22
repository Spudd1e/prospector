import { expect, test } from "bun:test";
import { appendNew, inOrderOf, smeltPath, smeltQuery, toggleItem } from "./smeltSearch";

test.each([
  [null, " ", {}],
  [null, "flux ", { q: "flux" }],
  ["v", "", { veinId: "v" }],
  ["v", "flux", { q: "flux", currentVeinId: "v" }],
])("smeltQuery(%p, %p)", (veinId, text, expected) => {
  expect(smeltQuery(veinId, text)).toEqual(expected);
});

test("tags cover every Vein, with the current one first", () => {
  expect(smeltQuery(null, "", ["a", "b"])).toEqual({ tags: "a,b" });
  expect(smeltQuery("v", "", ["a"])).toEqual({ tags: "a", currentVeinId: "v" });
  expect(smeltQuery("v", "x", ["a"])).toEqual({ q: "x", tags: "a", currentVeinId: "v" });
});

test("smeltPath keeps both filters", () => {
  expect(smeltPath(null)).toBe("/smelt");
  expect(smeltPath("v", ["a", "c#"])).toBe("/smelt?tag=a&tag=c%23&vein=v");
});

const a = { id: "a" };
const b = { id: "b" };

test("appendNew skips rows already shown", () => {
  expect(appendNew([a], [a, b])).toEqual([a, b]);
});

test("toggleItem adds at the end and removes", () => {
  expect(toggleItem([a], b)).toEqual([a, b]);
  expect(toggleItem([a, b], a)).toEqual([b]);
});

test("inOrderOf follows the ids and drops unknown ones", () => {
  expect(inOrderOf(["b", "gone", "a"], [a, b])).toEqual([b, a]);
});
