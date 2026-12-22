import {
  normalizeTags,
  wordMatcher,
  type Nugget,
  type NuggetCreateInput,
  type NuggetPage,
  type NuggetQuery,
  type NuggetSummary,
  type NuggetUpdateInput,
} from "@/types";
import type { NuggetRepository } from "../../repository";
import { nuggetSnippet } from "../../snippet";
import { pageAfter } from "../../cursor";
import { BATCH_SIZE } from "../../batch";
import { db } from "./client";
import { and, eq, sql } from "drizzle-orm";
import { nuggets, shafts, veins } from "./schema";
import { assertLiveParent, live, nuggetColumns, trashMark } from "./live";
import { writeLinks } from "./links";

// What a list reads of a Nugget; `content` is only the start, enough for the snippet.
const summaryColumns = {
  id: nuggets.id,
  title: nuggets.title,
  tags: nuggets.tags,
  updatedAt: nuggets.updatedAt,
  content: sql<string>`substr(${nuggets.content}, 1, 4000)`,
};

const toSummary = <T extends { content: string }>({ content, ...rest }: T) => ({
  ...rest,
  snippet: nuggetSnippet(content),
});

export class SqliteNuggetRepo implements NuggetRepository {
  /** Throws ParentNotFoundError if the vein doesn't exist or is in the Trash. */
  async create(input: NuggetCreateInput): Promise<Nugget | null> {
    const now = new Date().toISOString();
    const id = Bun.randomUUIDv7();
    return db.transaction((tx) => {
      assertLiveParent(tx, veins, input.veinId);
      const newNugget = tx
        .insert(nuggets)
        .values({
          ...input,
          tags: normalizeTags(input.tags),
          id,
          createdAt: now,
          updatedAt: now,
          kind: "nugget",
        })
        .returning(nuggetColumns)
        .get();
      writeLinks(tx, id, input.content);
      return (newNugget as Nugget) ?? null;
    });
  }

  async getById(id: string): Promise<Nugget | null> {
    const result = await db
      .select(nuggetColumns)
      .from(nuggets)
      .where(and(eq(nuggets.id, id), live(nuggets)));
    return (result[0] as Nugget) ?? null;
  }
  async getByVeinId(veinId: string): Promise<NuggetSummary[]> {
    const rows = await db
      .select(summaryColumns)
      .from(nuggets)
      .where(and(eq(nuggets.veinId, veinId), live(nuggets)));
    return rows.map(toSummary);
  }
  // Matching runs here rather than in SQL: SQLite only ignores case for ASCII letters. A search
  // therefore reads every live Nugget's content; full-text indexing is PRSP-90.
  async search(query: NuggetQuery): Promise<NuggetPage> {
    const text = query.q?.trim() ?? "";
    const rows = await db
      .select({
        ...summaryColumns,
        ...(text && { content: nuggets.content }),
        veinId: veins.id,
        veinTitle: veins.title,
        shaftId: shafts.id,
        shaftTitle: shafts.title,
      })
      .from(nuggets)
      .innerJoin(veins, eq(nuggets.veinId, veins.id))
      .innerJoin(shafts, eq(veins.shaftId, shafts.id))
      .where(
        and(
          live(nuggets),
          live(veins),
          live(shafts),
          // An empty value is no filter, as for the other parameters.
          query.veinId ? eq(nuggets.veinId, query.veinId) : undefined,
        ),
      );
    const matches = wordMatcher(text);
    const wanted = normalizeTags(query.tags?.split(",") ?? []);
    const found = rows.filter(
      (row) => wanted.every((tag) => row.tags.includes(tag)) && matches(row.title, row.content),
    );
    const { items, nextCursor } = pageAfter(
      found,
      (row) => ({
        group: row.veinId === query.currentVeinId ? 0 : 1,
        updatedAt: row.updatedAt,
        id: row.id,
      }),
      query.all ? found.length : BATCH_SIZE,
      query.all ? undefined : query.cursor,
      query.currentVeinId ?? "",
    );
    return { items: items.map(toSummary), total: found.length, nextCursor };
  }
  async listTags(): Promise<string[]> {
    const rows = await db.select({ tags: nuggets.tags }).from(nuggets).where(live(nuggets));
    return [...new Set(rows.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b));
  }
  async update(id: string, input: NuggetUpdateInput): Promise<Nugget | null> {
    return db.transaction((tx) => {
      const where = and(eq(nuggets.id, id), live(nuggets));
      // A missing nugget is reported (null → 404) before a bad parent (400).
      if (!tx.select({ id: nuggets.id }).from(nuggets).where(where).get()) return null;
      if (input.veinId !== undefined) assertLiveParent(tx, veins, input.veinId);
      const updated = tx
        .update(nuggets)
        .set({
          ...input,
          ...(input.tags && { tags: normalizeTags(input.tags) }),
          updatedAt: new Date().toISOString(),
        })
        .where(where)
        .returning(nuggetColumns)
        .get();
      if (input.content !== undefined) writeLinks(tx, id, input.content);
      return (updated as Nugget) ?? null;
    });
  }

  /** Moves the nugget to the Trash. */
  async delete(id: string): Promise<boolean> {
    const deleted = await db
      .update(nuggets)
      .set(trashMark(id))
      .where(and(eq(nuggets.id, id), live(nuggets)))
      .returning({ id: nuggets.id });
    return deleted.length > 0;
  }
}
