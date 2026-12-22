import { findNuggetIds, type NuggetLinks, type OutgoingLink } from "@/types";
import { and, asc, eq, sql } from "drizzle-orm";
import type { LinkRepository } from "../../repository";
import { db } from "./client";
import { nuggetLinks, nuggets, veins } from "./schema";
import { live } from "./live";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Rows per insert, well under SQLite's limit on bound values.
const INSERT_SIZE = 500;

/** Replaces a Nugget's indexed links with those in `content`; call inside the write that saves it. */
export function writeLinks(tx: Tx, sourceId: string, content: string) {
  tx.delete(nuggetLinks).where(eq(nuggetLinks.sourceId, sourceId)).run();
  const targets = findNuggetIds(content);
  for (let i = 0; i < targets.length; i += INSERT_SIZE) {
    tx.insert(nuggetLinks)
      .values(targets.slice(i, i + INSERT_SIZE).map((targetId) => ({ sourceId, targetId })))
      .run();
  }
}

// A target's state needs the Nugget even when it is trashed, so this joins without live().
function readOutgoing(tx: Tx, sourceId: string): OutgoingLink[] {
  return tx
    .select({
      id: nuggetLinks.targetId,
      title: nuggets.title,
      veinId: nuggets.veinId,
      shaftId: veins.shaftId,
      deletedAt: nuggets.deletedAt,
    })
    .from(nuggetLinks)
    .leftJoin(nuggets, eq(nuggets.id, nuggetLinks.targetId))
    .leftJoin(veins, eq(veins.id, nuggets.veinId))
    .where(eq(nuggetLinks.sourceId, sourceId))
    .orderBy(sql`${nuggetLinks}.rowid`) // the order they first appear in the content
    .all()
    .map(({ id, title, veinId, shaftId, deletedAt }): OutgoingLink => {
      if (title === null) return { id, state: "missing" };
      if (deletedAt !== null) return { id, state: "trashed", title };
      return { id, state: "live", title, veinId: veinId!, shaftId: shaftId! };
    });
}

export class SqliteLinkRepo implements LinkRepository {
  async get(nuggetId: string): Promise<NuggetLinks | null> {
    return db.transaction((tx) => {
      const exists = tx
        .select({ id: nuggets.id })
        .from(nuggets)
        .where(and(eq(nuggets.id, nuggetId), live(nuggets)))
        .get();
      if (!exists) return null;
      const incoming = tx
        .select({
          id: nuggets.id,
          title: nuggets.title,
          veinId: nuggets.veinId,
          shaftId: veins.shaftId,
        })
        .from(nuggetLinks)
        .innerJoin(nuggets, eq(nuggets.id, nuggetLinks.sourceId))
        .innerJoin(veins, eq(veins.id, nuggets.veinId))
        .where(and(eq(nuggetLinks.targetId, nuggetId), live(nuggets), live(veins)))
        .orderBy(asc(nuggets.title), asc(nuggets.id))
        .all();
      return { outgoing: readOutgoing(tx, nuggetId), incoming };
    });
  }
}
