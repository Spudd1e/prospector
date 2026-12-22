import type { NodeKind } from "./treeModel";

// What the tree's row menu offers per kind, and which drops move something. Plain data, so the
// component only renders it.

export type TreeAction = "new-vein" | "new-nugget" | "rename" | "move" | "delete";

export const ACTION_LABEL: Record<TreeAction, string> = {
  "new-vein": "New vein",
  "new-nugget": "New nugget",
  rename: "Rename",
  move: "Move",
  delete: "Delete",
};

const ACTIONS: Record<NodeKind, TreeAction[]> = {
  shaft: ["new-vein", "rename", "delete"],
  vein: ["new-nugget", "rename", "move", "delete"],
  nugget: ["rename", "move", "delete"],
};

export const actionsFor = (kind: NodeKind): TreeAction[] => ACTIONS[kind];

// What a dragged row is: its kind, id and the id of the parent it sits under.
export type DragItem = { kind: NodeKind; id: string; parentId: string | null };
export type DropTarget = { kind: NodeKind; id: string };

// A Vein drops on a Shaft and a Nugget on a Vein, each only onto a different parent.
export function canDrop(drag: DragItem, target: DropTarget): boolean {
  if (drag.kind === "vein") return target.kind === "shaft" && target.id !== drag.parentId;
  if (drag.kind === "nugget") return target.kind === "vein" && target.id !== drag.parentId;
  return false;
}
