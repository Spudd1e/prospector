import {
  normalizeTags,
  type Ingot,
  type IngotCreateInput,
  type IngotQuery,
  type IngotSearchPage,
  type IngotSource,
  type IngotSummary,
  type IngotUpdateInput,
} from "@/types";
import type { IngotRepository } from "../../repository";
import { SourceNotFoundError } from "../../errors";
import { pageAfter } from "../../cursor";
import { BATCH_SIZE } from "../../batch";
import { db } from "./client";
import { ingotSources, ingots, nuggets, veins } from "./schema";
import { ingotColumns, live, trashMark } from "./live";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = Omit<Ingot, "sources" | "tags" | "description"> & { description: string | null };

// A source's state needs the Nugget even when it is trashed, so this joins without live().
function readSources(tx: Tx, ingotIds: string[], withContent = false) {
  if (ingotIds.length === 0) return [];
  return tx
    .select({
      ingotId: ingotSources.ingotId,
      nuggetId: ingotSources.nuggetId,
      position: ingotSources.position,
      tags: nuggets.tags,
      title: nuggets.title,
      veinId: nuggets.veinId,
      shaftId: veins.shaftId,
      // The Vault list doesn't need the text of every source.
      content: withContent ? nuggets.content : sql<string | null>`NULL`,
      nuggetExists: nuggets.id,
      deletedAt: nuggets.deletedAt,
    })
    .from(ingotSources)
    .leftJoin(nuggets, eq(nuggets.id, ingotSources.nuggetId))
    .leftJoin(veins, eq(veins.id, nuggets.veinId))
    .where(inArray(ingotSources.ingotId, ingotIds))
    .orderBy(ingotSources.position)
    .all();
}

type SourceRow = ReturnType<typeof readSources>[number];

const stateOf = (r: SourceRow): IngotSource["state"] =>
  r.nuggetExists === null ? "missing" : r.deletedAt === null ? "live" : "trashed";

// The union of the live sources' tags, in first-seen order.
const tagUnion = (rows: SourceRow[]) => [
  ...new Set(rows.filter((r) => stateOf(r) === "live").flatMap((r) => r.tags ?? [])),
];

function toIngot(row: Row, sources: SourceRow[]): Ingot {
  const { description, ...rest } = row;
  return {
    ...rest,
    ...(description === null ? {} : { description }),
    tags: tagUnion(sources),
    sources: sources.map((s) => ({
      nuggetId: s.nuggetId,
      position: s.position,
      state: stateOf(s),
      ...(stateOf(s) === "live" && s.title !== null
        ? {
            title: s.title,
            ...(s.content === null ? {} : { content: s.content }),
            ...(s.veinId === null || s.shaftId === null
              ? {}
              : { veinId: s.veinId, shaftId: s.shaftId }),
          }
        : {}),
    })),
  };
}

function assertLiveSources(tx: Tx, nuggetIds: string[]) {
  if (nuggetIds.length === 0) return;
  const found = new Set(
    tx
      .select({ id: nuggets.id })
      .from(nuggets)
      .where(and(inArray(nuggets.id, nuggetIds), live(nuggets)))
      .all()
      .map((n) => n.id),
  );
  const missing = nuggetIds.filter((id) => !found.has(id));
  if (missing.length) throw new SourceNotFoundError(missing);
}

function writeSources(tx: Tx, ingotId: string, nuggetIds: string[]) {
  tx.delete(ingotSources).where(eq(ingotSources.ingotId, ingotId)).run();
  if (nuggetIds.length === 0) return;
  tx.insert(ingotSources)
    .values(nuggetIds.map((nuggetId, position) => ({ ingotId, nuggetId, position })))
    .run();
}

/** A live Ingot with its sources resolved to the Nuggets' current title and content. */
export function readOne(tx: Tx, id: string): Ingot | null {
  const row = tx
    .select(ingotColumns)
    .from(ingots)
    .where(and(eq(ingots.id, id), live(ingots)))
    .get();
  return row ? toIngot(row as Row, readSources(tx, [id], true)) : null;
}

export class SqliteIngotRepo implements IngotRepository {
  async list(): Promise<IngotSummary[]> {
    return db.transaction((tx) => {
      const rows = tx
        .select(ingotColumns)
        .from(ingots)
        .where(live(ingots))
        .orderBy(desc(ingots.createdAt))
        .all() as Row[];
      const sources = readSources(
        tx,
        rows.map((r) => r.id),
      );
      return rows.map((row) => {
        const own = sources.filter((s) => s.ingotId === row.id);
        const { sources: _s, ...summary } = toIngot(row, own);
        return { ...summary, sourceCount: own.length };
      });
    });
  }

  // Tags are computed from the sources, so matching runs over the summaries rather than in SQL.
  async search(query: IngotQuery): Promise<IngotSearchPage> {
    const wanted = normalizeTags(query.tags?.split(",") ?? []);
    const found = (await this.list()).filter((i) => wanted.every((tag) => i.tags.includes(tag)));
    const { items, nextCursor } = pageAfter(
      found,
      (ingot) => ({ group: 0, updatedAt: ingot.updatedAt, id: ingot.id }),
      BATCH_SIZE,
      query.cursor,
    );
    return { items, total: found.length, nextCursor };
  }

  async listByNugget(nuggetId: string): Promise<{ id: string; title: string }[]> {
    return db
      .select({ id: ingots.id, title: ingots.title })
      .from(ingotSources)
      .innerJoin(ingots, eq(ingots.id, ingotSources.ingotId))
      .where(and(eq(ingotSources.nuggetId, nuggetId), live(ingots)))
      .orderBy(ingots.title);
  }

  async getById(id: string): Promise<Ingot | null> {
    return db.transaction((tx) => readOne(tx, id));
  }

  async create(input: IngotCreateInput): Promise<Ingot> {
    const now = new Date().toISOString();
    const id = Bun.randomUUIDv7();
    return db.transaction((tx) => {
      assertLiveSources(tx, input.nuggetIds);
      tx.insert(ingots)
        .values({
          id,
          title: input.title,
          description: input.description ?? null,
          createdAt: now,
          updatedAt: now,
          kind: "ingot",
        })
        .run();
      writeSources(tx, id, input.nuggetIds);
      return readOne(tx, id)!;
    });
  }

  async update(id: string, input: IngotUpdateInput): Promise<Ingot | null> {
    return db.transaction((tx) => {
      const updated = tx
        .update(ingots)
        .set({ ...input, updatedAt: new Date().toISOString() })
        .where(and(eq(ingots.id, id), live(ingots)))
        .returning({ id: ingots.id })
        .get();
      return updated ? readOne(tx, id) : null;
    });
  }

  async setSources(id: string, nuggetIds: string[]): Promise<Ingot | null> {
    return db.transaction((tx) => {
      const exists = tx
        .select({ id: ingots.id })
        .from(ingots)
        .where(and(eq(ingots.id, id), live(ingots)))
        .get();
      if (!exists) return null;
      // A source the Ingot already has may stay even if its Nugget is in the Trash or gone (it can
      // return on a restore); only Nuggets being added have to be live.
      const kept = new Set(
        tx
          .select({ nuggetId: ingotSources.nuggetId })
          .from(ingotSources)
          .where(eq(ingotSources.ingotId, id))
          .all()
          .map((s) => s.nuggetId),
      );
      assertLiveSources(
        tx,
        nuggetIds.filter((n) => !kept.has(n)),
      );
      writeSources(tx, id, nuggetIds);
      tx.update(ingots).set({ updatedAt: new Date().toISOString() }).where(eq(ingots.id, id)).run();
      return readOne(tx, id);
    });
  }

  /** Moves the Ingot to the Trash; its source rows stay for a restore. */
  async delete(id: string): Promise<boolean> {
    const deleted = await db
      .update(ingots)
      .set(trashMark(id))
      .where(and(eq(ingots.id, id), live(ingots)))
      .returning({ id: ingots.id });
    return deleted.length > 0;
  }
}
