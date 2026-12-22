import { and, eq, getTableColumns, isNull } from "drizzle-orm";
import { ParentNotFoundError } from "../../errors";
import { db } from "./client";
import { ingots, nuggets, shafts, veins } from "./schema";

type NodeTable = typeof shafts | typeof veins | typeof nuggets | typeof ingots;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Condition matching rows that aren't in the Trash (decision 0004). Rule:
 * every query on a node table filters with this, apart from Trash and
 * purge code that deliberately reads trashed rows.
 */
export function live(table: NodeTable) {
  return isNull(table.deletedAt);
}

/** The table's columns minus the soft-delete ones, which never leave the driver. */
function nodeColumns<T extends NodeTable>(table: T) {
  const { deletedAt: _d, deletionRootId: _r, ...columns } = getTableColumns(table);
  return columns;
}
export const shaftColumns = nodeColumns(shafts);
export const veinColumns = nodeColumns(veins);
export const nuggetColumns = nodeColumns(nuggets);
export const ingotColumns = nodeColumns(ingots);

/** Throws ParentNotFoundError unless `id` is a live row of `table`. */
export function assertLiveParent(
  tx: Tx,
  table: typeof shafts | typeof veins,
  id: string,
) {
  const parent = tx
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, id), live(table)))
    .get();
  if (!parent) {
    throw new ParentNotFoundError(table === shafts ? "shaft" : "vein", id);
  }
}

/** Values that move a row to the Trash as part of deleting `rootId`. */
export function trashMark(rootId: string) {
  return { deletedAt: new Date().toISOString(), deletionRootId: rootId };
}
