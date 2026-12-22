import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { eq } from "drizzle-orm";
import { resetDb } from "../../../test/helpers";
import { ParentInTrashError } from "../../errors";
import { db } from "./client";
import { nuggets, shafts, veins } from "./schema";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteTrashRepo } from "./trash";
import { SqliteVeinRepo } from "./vein";

const shaftRepo = new SqliteShaftRepo();
const veinRepo = new SqliteVeinRepo();
const nuggetRepo = new SqliteNuggetRepo();
const trash = new SqliteTrashRepo();

const at = (day: number) =>
  setSystemTime(new Date(`2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`));

/** Shaft "S" → Vein "V" → Nuggets "N1", "N2", created on day 1. */
async function tree() {
  at(1);
  const shaft = (await shaftRepo.create({ title: "S" }))!;
  const vein = (await veinRepo.create({ title: "V", shaftId: shaft.id }))!;
  const n1 = (await nuggetRepo.create({ title: "N1", content: "", tags: [], veinId: vein.id }))!;
  const n2 = (await nuggetRepo.create({ title: "N2", content: "", tags: [], veinId: vein.id }))!;
  return { shaft, vein, n1, n2 };
}

async function rowExists(table: typeof shafts | typeof veins | typeof nuggets, id: string) {
  return (await db.select({ id: table.id }).from(table).where(eq(table.id, id))).length > 0;
}

beforeEach(resetDb);
afterEach(() => setSystemTime());

describe("SqliteTrashRepo.list", () => {
  test("is empty with nothing deleted", async () => {
    await tree();
    expect(await trash.list()).toEqual([]);
  });

  test("lists deletion roots only, newest first, with ancestors and descendant counts", async () => {
    const { shaft, vein, n1 } = await tree();
    at(2);
    await nuggetRepo.delete(n1.id);
    at(3);
    await veinRepo.delete(vein.id);

    expect(await trash.list()).toEqual([
      {
        id: vein.id,
        kind: "vein",
        title: "V",
        deletedAt: "2026-01-03T00:00:00.000Z",
        ancestors: [{ id: shaft.id, kind: "shaft", title: "S" }],
        // N2 went with it; N1 was already in the Trash under its own entry.
        descendantCount: 1,
      },
      {
        id: n1.id,
        kind: "nugget",
        title: "N1",
        deletedAt: "2026-01-02T00:00:00.000Z",
        ancestors: [
          { id: shaft.id, kind: "shaft", title: "S" },
          { id: vein.id, kind: "vein", title: "V" },
        ],
        descendantCount: 0,
      },
    ]);
  });

  test("a deleted shaft counts its veins and nuggets", async () => {
    const { shaft } = await tree();
    await shaftRepo.delete(shaft.id);

    const [entry] = await trash.list();
    expect(entry).toMatchObject({ id: shaft.id, kind: "shaft", ancestors: [], descendantCount: 3 });
  });
});

describe("SqliteTrashRepo.restore", () => {
  test("restores the root and everything deleted with it", async () => {
    const { shaft, vein, n1, n2 } = await tree();
    await shaftRepo.delete(shaft.id);

    const restored = await trash.restore(shaft.id);

    expect(restored).toEqual(shaft);
    expect(await veinRepo.getById(vein.id)).toEqual(vein);
    expect(await nuggetRepo.getById(n1.id)).toEqual(n1);
    expect(await nuggetRepo.getById(n2.id)).toEqual(n2);
    expect(await trash.list()).toEqual([]);
  });

  test("an earlier, separate delete stays in the Trash", async () => {
    const { vein, n1, n2 } = await tree();
    await nuggetRepo.delete(n1.id);
    await veinRepo.delete(vein.id);

    await trash.restore(vein.id);

    expect(await nuggetRepo.getById(n2.id)).not.toBeNull();
    expect(await nuggetRepo.getById(n1.id)).toBeNull();
    expect((await trash.list()).map((e) => e.id)).toEqual([n1.id]);
  });

  test("refuses while the parent is in the Trash, and works once it's restored", async () => {
    const { vein, n1 } = await tree();
    await nuggetRepo.delete(n1.id);
    await veinRepo.delete(vein.id);

    await expect(trash.restore(n1.id)).rejects.toThrow(ParentInTrashError);
    expect(await nuggetRepo.getById(n1.id)).toBeNull();

    await trash.restore(vein.id);
    expect(await trash.restore(n1.id)).toEqual(n1);
  });

  test("a vein waits for its trashed shaft to be restored first", async () => {
    const { shaft, vein } = await tree();
    await veinRepo.delete(vein.id);
    await shaftRepo.delete(shaft.id);

    const refused = trash.restore(vein.id);
    await expect(refused).rejects.toThrow(ParentInTrashError);
    await expect(refused).rejects.toMatchObject({ parentKind: "shaft", parentId: shaft.id });

    await trash.restore(shaft.id);
    expect(await trash.restore(vein.id)).toEqual(vein);
  });

  test("returns null for an id that isn't a deletion root", async () => {
    const { shaft, vein, n1 } = await tree();
    expect(await trash.restore("missing")).toBeNull();
    expect(await trash.restore(n1.id)).toBeNull(); // live
    await shaftRepo.delete(shaft.id);
    expect(await trash.restore(vein.id)).toBeNull(); // deleted with its shaft
    expect(await veinRepo.getById(vein.id)).toBeNull();
  });
});

describe("SqliteTrashRepo.purge", () => {
  test("permanently deletes the root, its descendants and older trash under it", async () => {
    const { shaft, vein, n1, n2 } = await tree();
    await nuggetRepo.delete(n1.id);
    await shaftRepo.delete(shaft.id);

    expect(await trash.purge(shaft.id)).toBe(true);

    expect(await rowExists(shafts, shaft.id)).toBe(false);
    expect(await rowExists(veins, vein.id)).toBe(false);
    expect(await rowExists(nuggets, n1.id)).toBe(false);
    expect(await rowExists(nuggets, n2.id)).toBe(false);
    expect(await trash.list()).toEqual([]);
  });

  test("returns false for an id that isn't a deletion root, changing nothing", async () => {
    const { shaft, vein } = await tree();
    expect(await trash.purge("missing")).toBe(false);
    expect(await trash.purge(vein.id)).toBe(false); // live
    await shaftRepo.delete(shaft.id);
    expect(await trash.purge(vein.id)).toBe(false); // deleted with its shaft
    expect(await rowExists(veins, vein.id)).toBe(true);
  });
});

describe("SqliteTrashRepo.purgeExpired", () => {
  test("purges only what was deleted before the cutoff, and counts it", async () => {
    const { shaft, vein, n1, n2 } = await tree();
    const other = (await shaftRepo.create({ title: "Other" }))!;
    at(2);
    await veinRepo.delete(vein.id); // vein + 2 nuggets
    at(5);
    await shaftRepo.delete(other.id);

    const purged = await trash.purgeExpired(new Date("2026-01-03T00:00:00.000Z"));

    expect(purged).toBe(3);
    expect(await rowExists(veins, vein.id)).toBe(false);
    expect(await rowExists(nuggets, n1.id)).toBe(false);
    expect(await rowExists(nuggets, n2.id)).toBe(false);
    expect(await shaftRepo.getById(shaft.id)).toEqual(shaft); // live, untouched
    expect((await trash.list()).map((e) => e.id)).toEqual([other.id]);
  });

  test("counts every row across levels, including older trash nested under a shaft", async () => {
    const { shaft, vein, n1, n2 } = await tree();
    at(1);
    await nuggetRepo.delete(n1.id);
    at(2);
    await shaftRepo.delete(shaft.id);

    expect(await trash.purgeExpired(new Date("2026-01-03T00:00:00.000Z"))).toBe(4);
    for (const [table, id] of [
      [shafts, shaft.id],
      [veins, vein.id],
      [nuggets, n1.id],
      [nuggets, n2.id],
    ] as const) {
      expect(await rowExists(table, id)).toBe(false);
    }
  });

  test("purges nothing when nothing is old enough", async () => {
    const { vein } = await tree();
    at(2);
    await veinRepo.delete(vein.id);
    expect(await trash.purgeExpired(new Date("2026-01-02T00:00:00.000Z"))).toBe(0);
    expect(await rowExists(veins, vein.id)).toBe(true);
  });
});
