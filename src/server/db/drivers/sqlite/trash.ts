import type { Node, Nugget, Shaft, TrashEntry, Vein } from "@/types";
import type { TrashRepository } from "../../repository";
import { ParentInTrashError } from "../../errors";
import { db } from "./client";
import { ingots, nuggets, shafts, veins } from "./schema";
import { ingotColumns, nuggetColumns, shaftColumns, veinColumns } from "./live";
import { readOne as readIngot } from "./ingot";
import { and, count, desc, eq, inArray, isNotNull, lt } from "drizzle-orm";

// This repository deliberately reads trashed rows, so it doesn't use live().

type NodeTable = typeof shafts | typeof veins | typeof nuggets | typeof ingots;

/** Rows the user deleted directly (not ones deleted along with a parent). */
const isDeletionRoot = (table: NodeTable) =>
  and(isNotNull(table.deletedAt), eq(table.id, table.deletionRootId));

const NOT_IN_TRASH = { deletedAt: null, deletionRootId: null };

export class SqliteTrashRepo implements TrashRepository {
  async list(): Promise<TrashEntry[]> {
    // One transaction so a concurrent restore or purge can't land between reads.
    return db.transaction((tx) => listInTransaction(tx));
  }

  async restore(id: string): Promise<Node | null> {
    return db.transaction((tx) => {
      const where = (t: NodeTable) => and(eq(t.id, id), isDeletionRoot(t));
      const shaft = tx.select(shaftColumns).from(shafts).where(where(shafts)).get();
      const vein = shaft ? undefined : tx.select(veinColumns).from(veins).where(where(veins)).get();
      const nugget =
        shaft || vein ? undefined : tx.select(nuggetColumns).from(nuggets).where(where(nuggets)).get();
      const ingot =
        shaft || vein || nugget
          ? undefined
          : tx.select(ingotColumns).from(ingots).where(where(ingots)).get();
      if (!shaft && !vein && !nugget && !ingot) return null;

      if (vein) assertParentNotTrashed(tx, shafts, vein.shaftId);
      if (nugget) assertParentNotTrashed(tx, veins, nugget.veinId);

      for (const table of [shafts, veins, nuggets, ingots]) {
        tx.update(table).set(NOT_IN_TRASH).where(eq(table.deletionRootId, id)).run();
      }
      return (shaft as Shaft) ?? (vein as Vein) ?? (nugget as Nugget) ?? readIngot(tx, id);
    });
  }

  async purge(id: string): Promise<boolean> {
    return db.transaction((tx) => {
      for (const table of [shafts, veins, nuggets, ingots]) {
        // Foreign keys cascade the hard delete to the root's descendants.
        const deleted = tx
          .delete(table)
          .where(and(eq(table.id, id), isDeletionRoot(table)))
          .returning({ id: table.id })
          .get();
        if (deleted) return true;
      }
      return false;
    });
  }

  async purgeExpired(before: Date): Promise<number> {
    const cutoff = before.toISOString();
    return db.transaction((tx) => {
      let purged = 0;
      // Children first, so each purged row is counted before a cascade removes it.
      for (const table of [ingots, nuggets, veins, shafts]) {
        purged += tx
          .delete(table)
          .where(lt(table.deletedAt, cutoff))
          .returning({ id: table.id })
          .all().length;
      }
      return purged;
    });
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function assertParentNotTrashed(tx: Tx, table: typeof shafts | typeof veins, parentId: string) {
  const parent = tx
    .select({ deletedAt: table.deletedAt })
    .from(table)
    .where(eq(table.id, parentId))
    .get();
  if (parent?.deletedAt) {
    throw new ParentInTrashError(table === shafts ? "shaft" : "vein", parentId);
  }
}

const unique = (ids: string[]) => [...new Set(ids)];

function listInTransaction(tx: Tx): TrashEntry[] {
  const rootFields = (t: NodeTable) => ({ id: t.id, title: t.title, deletedAt: t.deletedAt });
  const shaftRoots = tx.select(rootFields(shafts)).from(shafts).where(isDeletionRoot(shafts)).all();
  const veinRoots = tx
    .select({ ...rootFields(veins), shaftId: veins.shaftId })
    .from(veins)
    .where(isDeletionRoot(veins))
    .all();
  const nuggetRoots = tx
    .select({ ...rootFields(nuggets), veinId: nuggets.veinId })
    .from(nuggets)
    .where(isDeletionRoot(nuggets))
    .all();

  // Ancestors, whether live or trashed, for "was in Shaft › Vein".
  const veinIds = unique(nuggetRoots.map((n) => n.veinId));
  const parentVeins = veinIds.length
    ? tx
        .select({ id: veins.id, title: veins.title, shaftId: veins.shaftId })
        .from(veins)
        .where(inArray(veins.id, veinIds))
        .all()
    : [];
  const veinById = new Map(parentVeins.map((v) => [v.id, v]));
  const shaftIds = unique([...veinRoots.map((v) => v.shaftId), ...parentVeins.map((v) => v.shaftId)]);
  const parentShafts = shaftIds.length
    ? tx
        .select({ id: shafts.id, title: shafts.title })
        .from(shafts)
        .where(inArray(shafts.id, shaftIds))
        .all()
    : [];
  const shaftById = new Map(parentShafts.map((s) => [s.id, s]));
  const shaftAncestor = (id: string) => ({
    id,
    kind: "shaft" as const,
    title: shaftById.get(id)?.title ?? id,
  });

  const ingotRoots = tx.select(rootFields(ingots)).from(ingots).where(isDeletionRoot(ingots)).all();

  const sizes = deletionSizes(tx);
  const entry = (
    kind: TrashEntry["kind"],
    root: { id: string; title: string; deletedAt: string | null },
    ancestors: TrashEntry["ancestors"],
  ): TrashEntry => ({
    id: root.id,
    kind,
    title: root.title,
    deletedAt: root.deletedAt!,
    ancestors,
    descendantCount: (sizes.get(root.id) ?? 1) - 1,
  });

  return [
    ...shaftRoots.map((s) => entry("shaft", s, [])),
    // An Ingot has no parent and nothing under it: its source rows aren't Trash records.
    ...ingotRoots.map((i) => entry("ingot", i, [])),
    ...veinRoots.map((v) => entry("vein", v, [shaftAncestor(v.shaftId)])),
    ...nuggetRoots.map((n) => {
      const vein = veinById.get(n.veinId);
      return entry("nugget", n, [
        ...(vein ? [shaftAncestor(vein.shaftId)] : []),
        { id: n.veinId, kind: "vein" as const, title: vein?.title ?? n.veinId },
      ]);
    }),
  ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Number of trashed rows per deletion root, the root included. */
function deletionSizes(tx: Tx) {
  const sizes = new Map<string, number>();
  for (const table of [shafts, veins, nuggets, ingots]) {
    const rows = tx
      .select({ rootId: table.deletionRootId, n: count() })
      .from(table)
      .where(isNotNull(table.deletedAt))
      .groupBy(table.deletionRootId)
      .all();
    for (const { rootId, n } of rows) {
      if (rootId) sizes.set(rootId, (sizes.get(rootId) ?? 0) + n);
    }
  }
  return sizes;
}
