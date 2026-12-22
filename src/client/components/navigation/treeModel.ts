import type { LoadResult } from "@/client/services/loadResult";
import type { NuggetSummary, Shaft, Vein } from "@/types";
import { parseBreadcrumbPath } from "./breadcrumbPath";

// The sidebar tree as plain data: which rows are visible, which is active, and what a key press
// does. The component only renders this and applies the actions.

export type NodeKind = "shaft" | "vein" | "nugget";
export const nodeKey = (kind: NodeKind, id: string) => `${kind}:${id}`;

export type TreeItem = {
  type: "item";
  key: string;
  kind: NodeKind;
  id: string;
  title: string;
  level: 1 | 2 | 3;
  parentKey: string | null;
  to: string;
  // Shafts and Veins can be expanded; Nuggets are leaves.
  expandable: boolean;
  expanded: boolean;
  active: boolean;
};

// A line under an expanded node while its children load, failed to load or don't exist.
export type TreeStatus = {
  type: "status";
  key: string;
  parentKey: string;
  level: 1 | 2 | 3;
  status: "loading" | "failed" | "empty";
};

export type TreeRow = TreeItem | TreeStatus;

export type TreeData = {
  shafts: Shaft[];
  // Children by parent id; undefined until that parent has been expanded and its load answered.
  veins: Record<string, LoadResult<Vein[]> | undefined>;
  nuggets: Record<string, LoadResult<NuggetSummary[]> | undefined>;
  // Keys (`shaft:<id>`, `vein:<id>`) of the expanded nodes.
  expanded: ReadonlySet<string>;
  activeKey: string | null;
};

const enc = encodeURIComponent;

export function buildRows(data: TreeData): TreeRow[] {
  const rows: TreeRow[] = [];
  // A node is listed once: after a move, a parent whose refresh failed may still list it.
  const seen = new Set<string>();
  const first = (key: string) => (seen.has(key) ? false : (seen.add(key), true));

  const children = <T>(
    parentKey: string,
    result: LoadResult<T[]> | undefined,
    level: 2 | 3,
    add: (items: T[]) => void,
  ) => {
    if (result === undefined) rows.push({ type: "status", key: `${parentKey}:status`, parentKey, level, status: "loading" });
    else if (result.status !== "ok") rows.push({ type: "status", key: `${parentKey}:status`, parentKey, level, status: "failed" });
    else if (result.data.length === 0) rows.push({ type: "status", key: `${parentKey}:status`, parentKey, level, status: "empty" });
    else add(result.data);
  };

  for (const shaft of data.shafts) {
    const shaftKey = nodeKey("shaft", shaft.id);
    if (!first(shaftKey)) continue;
    const shaftTo = `/shafts/${enc(shaft.id)}`;
    const shaftOpen = data.expanded.has(shaftKey);
    rows.push({
      type: "item", key: shaftKey, kind: "shaft", id: shaft.id, title: shaft.title, level: 1,
      parentKey: null, to: shaftTo, expandable: true, expanded: shaftOpen, active: data.activeKey === shaftKey,
    });
    if (!shaftOpen) continue;

    children(shaftKey, data.veins[shaft.id], 2, (veins) => {
      for (const vein of veins) {
        const veinKey = nodeKey("vein", vein.id);
        if (!first(veinKey)) continue;
        const veinTo = `${shaftTo}/veins/${enc(vein.id)}`;
        const veinOpen = data.expanded.has(veinKey);
        rows.push({
          type: "item", key: veinKey, kind: "vein", id: vein.id, title: vein.title, level: 2,
          parentKey: shaftKey, to: veinTo, expandable: true, expanded: veinOpen, active: data.activeKey === veinKey,
        });
        if (!veinOpen) continue;

        children(veinKey, data.nuggets[vein.id], 3, (nuggets) => {
          for (const nugget of nuggets) {
            const nuggetKey = nodeKey("nugget", nugget.id);
            if (!first(nuggetKey)) continue;
            rows.push({
              type: "item", key: nuggetKey, kind: "nugget", id: nugget.id, title: nugget.title, level: 3,
              parentKey: veinKey, to: `${veinTo}/nuggets/${enc(nugget.id)}`, expandable: false, expanded: false,
              active: data.activeKey === nuggetKey,
            });
          }
        });
      }
    });
  }
  return rows;
}

// The deepest node the URL points at, as a key.
export function activeKeyFor(pathname: string): string | null {
  const { shaftId, veinId, nuggetId } = parseBreadcrumbPath(pathname);
  if (nuggetId) return nodeKey("nugget", nuggetId);
  if (veinId) return nodeKey("vein", veinId);
  if (shaftId) return nodeKey("shaft", shaftId);
  return null;
}

// The nodes to expand so the active one is visible: its Shaft and its Vein.
export function pathExpandKeys(pathname: string): string[] {
  const { shaftId, veinId } = parseBreadcrumbPath(pathname);
  return [shaftId && nodeKey("shaft", shaftId), veinId && nodeKey("vein", veinId)].filter(
    (k): k is string => !!k,
  );
}

export type TreeKeyAction = {
  focus?: string;
  toggle?: { key: string; open: boolean };
  navigate?: string;
};

// What a key does on the focused item, following the WAI-ARIA tree pattern. Null for keys the
// tree doesn't handle (so the browser keeps them).
export function treeKeyAction(rows: TreeRow[], focusedKey: string, key: string): TreeKeyAction | null {
  const items = rows.filter((r): r is TreeItem => r.type === "item");
  const i = items.findIndex((r) => r.key === focusedKey);
  const current = items[i];
  if (!current) return null;

  switch (key) {
    case "ArrowDown":
      return items[i + 1] ? { focus: items[i + 1]!.key } : {};
    case "ArrowUp":
      return items[i - 1] ? { focus: items[i - 1]!.key } : {};
    case "Home":
      return { focus: items[0]!.key };
    case "End":
      return { focus: items[items.length - 1]!.key };
    case "ArrowRight": {
      if (current.expandable && !current.expanded) return { toggle: { key: current.key, open: true } };
      const child = items.find((r) => r.parentKey === current.key);
      return child ? { focus: child.key } : {};
    }
    case "ArrowLeft": {
      if (current.expandable && current.expanded) return { toggle: { key: current.key, open: false } };
      return current.parentKey ? { focus: current.parentKey } : {};
    }
    case "Enter":
      return { navigate: current.to };
    case " ":
      return current.expandable ? { toggle: { key: current.key, open: !current.expanded } } : { navigate: current.to };
    default:
      return null;
  }
}
