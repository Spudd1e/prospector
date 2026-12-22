import { beforeEach, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { describeSearchContract } from "../../../test/searchContract";
import { resetDb } from "../../../test/helpers";
import { db } from "./client";
import { SqliteDriver } from "./driver";

const storage = new SqliteDriver();

describeSearchContract("SQLite", storage, resetDb);

describe("SQLite search index", () => {
  beforeEach(resetDb);

  async function nuggets(...titles: string[]) {
    const shaft = (await storage.shafts.create({ title: "S" }))!;
    const vein = (await storage.veins.create({ title: "V", shaftId: shaft.id }))!;
    const created = [];
    for (const title of titles) {
      created.push((await storage.nuggets.create({ title, content: "", tags: [], veinId: vein.id }))!);
    }
    return { shaft, created };
  }
  // [map rows of every kind, indexed Nuggets]
  const indexed = () =>
    db.get<[number, number]>(
      sql`select (select count(*) from search_rows), (select count(*) from nuggets_fts)`,
    );

  test("stays correct after VACUUM", async () => {
    const { created } = await nuggets("alpha", "bravo", "charlie");
    const [first, , last] = created;
    // A gap in the implicit rowids, which VACUUM closes.
    await storage.nuggets.delete(first!.id);
    await storage.trash.purge(first!.id);

    db.run(sql`vacuum`);

    expect((await storage.search.search("charlie", { limit: 20 })).map((r) => r.id)).toEqual([last!.id]);
  });

  test("a purge removes the index entries of everything it takes", async () => {
    const { shaft } = await nuggets("alpha", "bravo");
    // The Shaft, its Vein and two Nuggets.
    expect(indexed()).toEqual([4, 2]);

    await storage.shafts.delete(shaft.id);
    await storage.trash.purge(shaft.id);

    expect(indexed()).toEqual([0, 0]);
  });
});
