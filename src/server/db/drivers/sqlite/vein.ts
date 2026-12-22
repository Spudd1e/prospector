import type { Vein, VeinCreateInput, VeinUpdateInput } from "@/types";
import type { VeinRepository } from "../../repository";
import { db } from "./client";
import { nuggets, shafts, veins } from "./schema";
import { assertLiveParent, live, trashMark, veinColumns } from "./live";
import { and, eq } from "drizzle-orm";

export class SqliteVeinRepo implements VeinRepository {
  async getById(id: string): Promise<Vein | null> {
    const result = await db
      .select(veinColumns)
      .from(veins)
      .where(and(eq(veins.id, id), live(veins)));
    return (result[0] as Vein) ?? null;
  }
  async listVeins(): Promise<Vein[]> {
    const result = await db.select(veinColumns).from(veins).where(live(veins));
    return result as Vein[];
  }
  async listByShaftId(shaftId: string): Promise<Vein[]> {
    const result = await db
      .select(veinColumns)
      .from(veins)
      .where(and(eq(veins.shaftId, shaftId), live(veins)));
    return result as Vein[];
  }
  /** Throws ParentNotFoundError if the shaft doesn't exist or is in the Trash. */
  async create(input: VeinCreateInput): Promise<Vein | null> {
    const now = new Date().toISOString();
    const id = Bun.randomUUIDv7();
    return db.transaction((tx) => {
      assertLiveParent(tx, shafts, input.shaftId);
      const result = tx
        .insert(veins)
        .values({
          ...input,
          id,
          createdAt: now,
          updatedAt: now,
          kind: "vein",
        })
        .returning(veinColumns)
        .get();
      return (result as Vein) ?? null;
    });
  }
  async update(id: string, input: VeinUpdateInput): Promise<Vein | null> {
    return db.transaction((tx) => {
      const where = and(eq(veins.id, id), live(veins));
      // A missing vein is reported (null → 404) before a bad parent (400).
      if (!tx.select({ id: veins.id }).from(veins).where(where).get()) return null;
      if (input.shaftId !== undefined) assertLiveParent(tx, shafts, input.shaftId);
      const result = tx
        .update(veins)
        .set({ ...input, updatedAt: new Date().toISOString() })
        .where(where)
        .returning(veinColumns)
        .get();
      return (result as Vein) ?? null;
    });
  }
  /** Moves the vein and its live nuggets to the Trash. */
  async delete(id: string): Promise<boolean> {
    return db.transaction((tx) => {
      const mark = trashMark(id);
      const deleted = tx
        .update(veins)
        .set(mark)
        .where(and(eq(veins.id, id), live(veins)))
        .returning({ id: veins.id })
        .get();
      if (!deleted) return false;
      tx.update(nuggets)
        .set(mark)
        .where(and(eq(nuggets.veinId, id), live(nuggets)))
        .run();
      return true;
    });
  }
}
