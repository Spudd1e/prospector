import type { Shaft, ShaftCreateInput, ShaftUpdateInput } from "@/types";
import type { ShaftRepository } from "../../repository";
import { db } from "./client";
import { nuggets, shafts, veins } from "./schema";
import { live, shaftColumns, trashMark } from "./live";
import { and, eq, inArray } from "drizzle-orm";

export class SqliteShaftRepo implements ShaftRepository {
  async listShafts(): Promise<Shaft[]> {
    const result = await db.select(shaftColumns).from(shafts).where(live(shafts));
    return result as Shaft[];
  }

  async getById(id: string): Promise<Shaft | null> {
    const result = await db
      .select(shaftColumns)
      .from(shafts)
      .where(and(eq(shafts.id, id), live(shafts)));
    return (result[0] as Shaft) ?? null;
  }
  async create(input: ShaftCreateInput): Promise<Shaft | null> {
    const now = new Date().toISOString();
    const id = Bun.randomUUIDv7();
    const result = await db
      .insert(shafts)
      .values({
        ...input,
        createdAt: now,
        updatedAt: now,
        id,
        kind: "shaft",
      })
      .returning(shaftColumns);
    return (result[0] as Shaft) ?? null;
  }
  async update(id: string, input: ShaftUpdateInput): Promise<Shaft | null> {
    const [result] = await db
      .update(shafts)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(and(eq(shafts.id, id), live(shafts)))
      .returning(shaftColumns);
    return (result as Shaft) ?? null;
  }
  /** Moves the shaft, its live veins and their live nuggets to the Trash. */
  async delete(id: string): Promise<boolean> {
    return db.transaction((tx) => {
      const mark = trashMark(id);
      const deleted = tx
        .update(shafts)
        .set(mark)
        .where(and(eq(shafts.id, id), live(shafts)))
        .returning({ id: shafts.id })
        .get();
      if (!deleted) return false;

      // Nuggets first, while their veins are still live and selectable.
      const liveVeins = tx
        .select({ id: veins.id })
        .from(veins)
        .where(and(eq(veins.shaftId, id), live(veins)));
      tx.update(nuggets)
        .set(mark)
        .where(and(inArray(nuggets.veinId, liveVeins), live(nuggets)))
        .run();
      tx.update(veins)
        .set(mark)
        .where(and(eq(veins.shaftId, id), live(veins)))
        .run();
      return true;
    });
  }
}
