import { describe, expect, test } from "bun:test";
import { appendUnique, moveItem, toggleId } from "./sourceOrder";

describe("toggleId", () => {
  test("adds at the end, and removes when already selected", () => {
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b", "c"], "b")).toEqual(["a", "c"]);
    expect(toggleId([], "a")).toEqual(["a"]);
  });
});

describe("moveItem", () => {
  test("moves an item up, down or to any place", () => {
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });
  test("does not change the input list", () => {
    const list = ["a", "b"];
    moveItem(list, 0, 1);
    expect(list).toEqual(["a", "b"]);
  });
  test("an index off either end, or no move, leaves the list as it is", () => {
    const list = ["a", "b", "c"];
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, 2, 3)).toBe(list);
    expect(moveItem(list, 1, 1)).toBe(list);
    expect(moveItem(list, 5, 0)).toBe(list);
  });
});

describe("appendUnique", () => {
  test("adds new ids at the end, once each, and skips ones already there", () => {
    expect(appendUnique(["a", "b"], ["c", "a", "c", "d"])).toEqual(["a", "b", "c", "d"]);
    expect(appendUnique([], ["x"])).toEqual(["x"]);
    expect(appendUnique(["a"], [])).toEqual(["a"]);
  });
});
