import { describe, expect, test } from "bun:test";
import type { NuggetSummary, Shaft, Vein } from "@/types";
import {
  activeKeyFor,
  buildRows,
  pathExpandKeys,
  treeKeyAction,
  type TreeData,
  type TreeItem,
} from "./treeModel";

const shaft = (id: string, title = `Shaft ${id}`): Shaft =>
  ({ id, title, kind: "shaft", createdAt: "", updatedAt: "" }) as Shaft;
const vein = (id: string, shaftId: string, title = `Vein ${id}`): Vein =>
  ({ id, title, shaftId, kind: "vein", createdAt: "", updatedAt: "" }) as Vein;
const nugget = (id: string, title = `Nugget ${id}`): NuggetSummary => ({
  id,
  title,
  tags: [],
  updatedAt: "",
  snippet: "",
});

const data = (over: Partial<TreeData> = {}): TreeData => ({
  shafts: [shaft("s1"), shaft("s2")],
  veins: {},
  nuggets: {},
  expanded: new Set(),
  activeKey: null,
  ...over,
});

const keys = (rows: ReturnType<typeof buildRows>) => rows.map((r) => r.key);

describe("buildRows", () => {
  test("collapsed, only the Shafts are listed", () => {
    expect(keys(buildRows(data()))).toEqual(["shaft:s1", "shaft:s2"]);
  });

  test("an expanded Shaft shows a loading line until its Veins answer", () => {
    const rows = buildRows(data({ expanded: new Set(["shaft:s1"]) }));
    expect(rows.map((r) => r.type === "status" && r.status)).toEqual([false, "loading", false]);
  });

  test("an expanded Shaft lists its Veins, and an expanded Vein its Nuggets", () => {
    const rows = buildRows(
      data({
        expanded: new Set(["shaft:s1", "vein:v1"]),
        veins: { s1: { status: "ok", data: [vein("v1", "s1"), vein("v2", "s1")] } },
        nuggets: { v1: { status: "ok", data: [nugget("n1")] } },
      }),
    );
    expect(keys(rows)).toEqual(["shaft:s1", "vein:v1", "nugget:n1", "vein:v2", "shaft:s2"]);
    const n = rows.find((r) => r.key === "nugget:n1") as TreeItem;
    expect(n).toMatchObject({ level: 3, parentKey: "vein:v1", expandable: false });
    expect(n.to).toBe("/shafts/s1/veins/v1/nuggets/n1");
  });

  test("empty and failed children get a status line", () => {
    const rows = buildRows(
      data({
        expanded: new Set(["shaft:s1", "shaft:s2"]),
        veins: { s1: { status: "ok", data: [] }, s2: { status: "failed" } },
      }),
    );
    expect(rows.filter((r) => r.type === "status").map((r) => r.type === "status" && r.status)).toEqual([
      "empty",
      "failed",
    ]);
  });

  test("marks the active row and the expanded state", () => {
    const rows = buildRows(
      data({
        expanded: new Set(["shaft:s1"]),
        veins: { s1: { status: "ok", data: [vein("v1", "s1")] } },
        activeKey: "vein:v1",
      }),
    ) as TreeItem[];
    expect(rows.find((r) => r.key === "vein:v1")!.active).toBe(true);
    expect(rows.find((r) => r.key === "shaft:s1")).toMatchObject({ active: false, expanded: true });
  });

  test("lists a node once even if two parents still list it", () => {
    // A Nugget moved from Vein v1 to v2 while v1's refresh failed: v1's old list still has it.
    const rows = buildRows(
      data({
        expanded: new Set(["shaft:s1", "vein:v1", "vein:v2"]),
        veins: { s1: { status: "ok", data: [vein("v1", "s1"), vein("v2", "s1")] } },
        nuggets: {
          v1: { status: "ok", data: [nugget("n1")] },
          v2: { status: "ok", data: [nugget("n1")] },
        },
      }),
    );
    expect(keys(rows).filter((k) => k === "nugget:n1")).toHaveLength(1);
  });

  test("encodes ids in the links", () => {
    const rows = buildRows(data({ shafts: [shaft("a b")] })) as TreeItem[];
    expect(rows[0]!.to).toBe("/shafts/a%20b");
  });
});

describe("activeKeyFor and pathExpandKeys", () => {
  test("the deepest level in the URL is active", () => {
    expect(activeKeyFor("/")).toBeNull();
    expect(activeKeyFor("/shafts/s1")).toBe("shaft:s1");
    expect(activeKeyFor("/shafts/s1/veins/v1")).toBe("vein:v1");
    expect(activeKeyFor("/shafts/s1/veins/v1/nuggets/n1")).toBe("nugget:n1");
  });

  test("the Shaft and Vein on the path are expanded, never the Nugget", () => {
    expect(pathExpandKeys("/")).toEqual([]);
    expect(pathExpandKeys("/shafts/s1")).toEqual(["shaft:s1"]);
    expect(pathExpandKeys("/shafts/s1/veins/v1/nuggets/n1")).toEqual(["shaft:s1", "vein:v1"]);
  });
});

describe("treeKeyAction", () => {
  const rows = buildRows(
    data({
      expanded: new Set(["shaft:s1"]),
      veins: { s1: { status: "ok", data: [vein("v1", "s1")] } },
    }),
  );
  // shaft:s1 (open), vein:v1 (closed), shaft:s2 (closed)

  test("ArrowDown and ArrowUp move between visible rows and stop at the ends", () => {
    expect(treeKeyAction(rows, "shaft:s1", "ArrowDown")).toEqual({ focus: "vein:v1" });
    expect(treeKeyAction(rows, "vein:v1", "ArrowUp")).toEqual({ focus: "shaft:s1" });
    expect(treeKeyAction(rows, "shaft:s1", "ArrowUp")).toEqual({});
    expect(treeKeyAction(rows, "shaft:s2", "ArrowDown")).toEqual({});
  });

  test("Home and End jump to the first and last row", () => {
    expect(treeKeyAction(rows, "vein:v1", "Home")).toEqual({ focus: "shaft:s1" });
    expect(treeKeyAction(rows, "vein:v1", "End")).toEqual({ focus: "shaft:s2" });
  });

  test("ArrowRight opens a closed node, then moves into its first child", () => {
    expect(treeKeyAction(rows, "shaft:s2", "ArrowRight")).toEqual({
      toggle: { key: "shaft:s2", open: true },
    });
    expect(treeKeyAction(rows, "shaft:s1", "ArrowRight")).toEqual({ focus: "vein:v1" });
  });

  test("ArrowLeft closes an open node, otherwise moves to the parent", () => {
    expect(treeKeyAction(rows, "shaft:s1", "ArrowLeft")).toEqual({
      toggle: { key: "shaft:s1", open: false },
    });
    expect(treeKeyAction(rows, "vein:v1", "ArrowLeft")).toEqual({ focus: "shaft:s1" });
    expect(treeKeyAction(rows, "shaft:s2", "ArrowLeft")).toEqual({});
  });

  test("Enter goes to the row; Space toggles a node and opens a leaf", () => {
    expect(treeKeyAction(rows, "vein:v1", "Enter")).toEqual({ navigate: "/shafts/s1/veins/v1" });
    expect(treeKeyAction(rows, "shaft:s2", " ")).toEqual({ toggle: { key: "shaft:s2", open: true } });
  });

  test("leaves other keys alone, and an unknown focused row", () => {
    expect(treeKeyAction(rows, "shaft:s1", "a")).toBeNull();
    expect(treeKeyAction(rows, "gone", "ArrowDown")).toBeNull();
  });
});
