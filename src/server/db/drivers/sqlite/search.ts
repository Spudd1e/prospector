// SQLite's half of search: the FTS5 queries. The indexes are kept in step by triggers (see the
// baseline migration), so nothing here or in the other repositories writes to them.
import { and, desc, eq, sql, type Column } from "drizzle-orm";
import { toFtsQuery, type SearchKind } from "@/types";
import { SEARCH_WEIGHTS, searchRepository, type SearchIndex } from "../../search";
import { db } from "./client";
import { live } from "./live";
import { ingots, nuggets, shafts, veins } from "./schema";

// What a query on one kind's index needs, besides its table.
function fts(kind: SearchKind, terms: string[], titleOnly: boolean, titleColumn: Column) {
  const query = toFtsQuery(terms.join(" "));
  const table = sql.raw(`${kind}s_fts`);
  // In the order of the index's columns.
  const weights = sql.raw(Object.values(SEARCH_WEIGHTS[kind]).join(", "));
  return {
    table,
    // The join to search_rows, which maps an index rowid to a record's id.
    rows: sql`search_rows.rowid = ${table}.rowid and search_rows.kind = ${kind}`,
    matches: sql`${table} match ${titleOnly ? `title : (${query})` : query}`,
    // For titleOnly: titles no longer than what was typed first.
    shortTitlesFirst: sql`${Number(titleOnly)} and length(${titleColumn}) > ${terms.join(" ").length}`,
    // bm25 is lower for a better match.
    score: sql<number>`-bm25(${table}, ${weights})`,
  };
}

const isRecord = (id: Column) => sql`${id} = search_rows.id`;

const index: SearchIndex = {
  async shaft(terms, limit, { titleOnly }) {
    const { table, rows, matches, score, shortTitlesFirst } = fts("shaft", terms, titleOnly, shafts.title);
    const found = await db
      .select({ id: shafts.id, title: shafts.title, updatedAt: shafts.updatedAt, score })
      .from(sql`${table}`)
      .innerJoin(sql`search_rows`, rows)
      .innerJoin(shafts, isRecord(shafts.id))
      .where(and(matches, live(shafts)))
      .orderBy(shortTitlesFirst, desc(score), desc(shafts.updatedAt), desc(shafts.id))
      .limit(limit);
    return found.map((row) => ({ ...row, content: "" }));
  },

  async vein(terms, limit, { titleOnly }) {
    const { table, rows, matches, score, shortTitlesFirst } = fts("vein", terms, titleOnly, veins.title);
    const found = await db
      .select({
        id: veins.id,
        title: veins.title,
        updatedAt: veins.updatedAt,
        score,
        shaftId: shafts.id,
        shaftTitle: shafts.title,
      })
      .from(sql`${table}`)
      .innerJoin(sql`search_rows`, rows)
      .innerJoin(veins, isRecord(veins.id))
      .innerJoin(shafts, eq(veins.shaftId, shafts.id))
      .where(and(matches, live(veins), live(shafts)))
      .orderBy(shortTitlesFirst, desc(score), desc(veins.updatedAt), desc(veins.id))
      .limit(limit);
    return found.map((row) => ({ ...row, content: "" }));
  },

  async nugget(terms, limit, { titleOnly }) {
    const { table, rows, matches, score, shortTitlesFirst } = fts("nugget", terms, titleOnly, nuggets.title);
    return db
      .select({
        id: nuggets.id,
        title: nuggets.title,
        content: nuggets.content,
        updatedAt: nuggets.updatedAt,
        score,
        veinId: veins.id,
        veinTitle: veins.title,
        shaftId: shafts.id,
        shaftTitle: shafts.title,
      })
      .from(sql`${table}`)
      .innerJoin(sql`search_rows`, rows)
      .innerJoin(nuggets, isRecord(nuggets.id))
      .innerJoin(veins, eq(nuggets.veinId, veins.id))
      .innerJoin(shafts, eq(veins.shaftId, shafts.id))
      .where(and(matches, live(nuggets), live(veins), live(shafts)))
      .orderBy(shortTitlesFirst, desc(score), desc(nuggets.updatedAt), desc(nuggets.id))
      .limit(limit);
  },

  async ingot(terms, limit, { titleOnly }) {
    const { table, rows, matches, score, shortTitlesFirst } = fts("ingot", terms, titleOnly, ingots.title);
    return db
      .select({
        id: ingots.id,
        title: ingots.title,
        content: sql<string>`coalesce(${ingots.description}, '')`,
        updatedAt: ingots.updatedAt,
        score,
      })
      .from(sql`${table}`)
      .innerJoin(sql`search_rows`, rows)
      .innerJoin(ingots, isRecord(ingots.id))
      .where(and(matches, live(ingots)))
      .orderBy(shortTitlesFirst, desc(score), desc(ingots.updatedAt), desc(ingots.id))
      .limit(limit);
  },
};

export const sqliteSearchRepo = () => searchRepository(index);
