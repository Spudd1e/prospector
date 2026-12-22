import { describe, expect, test } from "bun:test";
import { actionsFor, canDrop } from "./treeActions";

describe("actionsFor", () => {
  test("offers each kind only the actions that apply to it", () => {
    expect(actionsFor("shaft")).toEqual(["new-vein", "rename", "delete"]);
    expect(actionsFor("vein")).toEqual(["new-nugget", "rename", "move", "delete"]);
    expect(actionsFor("nugget")).toEqual(["rename", "move", "delete"]);
  });
});

describe("canDrop", () => {
  test("a Vein moves to another Shaft", () => {
    expect(canDrop({ kind: "vein", id: "v", parentId: "s1" }, { kind: "shaft", id: "s2" })).toBe(
      true,
    );
  });
  test("a Nugget moves to another Vein", () => {
    expect(canDrop({ kind: "nugget", id: "n", parentId: "v1" }, { kind: "vein", id: "v2" })).toBe(
      true,
    );
  });
  test("dropping on the current parent does nothing", () => {
    expect(canDrop({ kind: "vein", id: "v", parentId: "s1" }, { kind: "shaft", id: "s1" })).toBe(
      false,
    );
    expect(canDrop({ kind: "nugget", id: "n", parentId: "v1" }, { kind: "vein", id: "v1" })).toBe(
      false,
    );
  });
  test("other combinations are rejected", () => {
    expect(canDrop({ kind: "vein", id: "v", parentId: "s1" }, { kind: "vein", id: "v2" })).toBe(
      false,
    );
    expect(canDrop({ kind: "nugget", id: "n", parentId: "v1" }, { kind: "shaft", id: "s2" })).toBe(
      false,
    );
    expect(canDrop({ kind: "shaft", id: "s", parentId: null }, { kind: "shaft", id: "s2" })).toBe(
      false,
    );
  });
});
