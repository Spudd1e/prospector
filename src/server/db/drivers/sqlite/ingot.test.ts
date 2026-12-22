import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { eq } from "drizzle-orm";
import { resetDb } from "../../../test/helpers";
import { SourceNotFoundError } from "../../errors";
import { db } from "./client";
import { ingotSources, ingots, nuggets } from "./schema";
import { SqliteIngotRepo } from "./ingot";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteTrashRepo } from "./trash";
import { SqliteVeinRepo } from "./vein";

const repo = new SqliteIngotRepo();
const nuggetRepo = new SqliteNuggetRepo();
let veinId: string;

const nugget = async (title: string, tags: string[] = []) =>
  (await nuggetRepo.create({ title, content: `${title} text`, tags, veinId }))!;

beforeEach(async () => {
  await resetDb();
  const shaft = (await new SqliteShaftRepo().create({ title: "S" }))!;
  veinId = (await new SqliteVeinRepo().create({ title: "V", shaftId: shaft.id }))!.id;
});
afterEach(() => setSystemTime());

describe("SqliteIngotRepo", () => {
  test("create returns the Ingot with its sources in order", async () => {
    const [a, b, c] = [await nugget("A"), await nugget("B"), await nugget("C")];
    const ingot = await repo.create({
      title: "Docs",
      description: "All of it",
      nuggetIds: [c!.id, a!.id, b!.id],
    });
    expect(ingot).toMatchObject({ title: "Docs", description: "All of it", kind: "ingot" });
    expect(ingot.id).toBeString();
    expect(ingot.sources.map((s) => [s.nuggetId, s.position, s.state])).toEqual([
      [c!.id, 0, "live"],
      [a!.id, 1, "live"],
      [b!.id, 2, "live"],
    ]);
    expect(await repo.getById(ingot.id)).toEqual(ingot);
  });

  test("an Ingot without a description has none, and can start empty", async () => {
    const ingot = await repo.create({ title: "Empty", nuggetIds: [] });
    expect(ingot.description).toBeUndefined();
    expect(ingot.sources).toEqual([]);
    expect(ingot.tags).toEqual([]);
  });

  test("create rejects a source that is not a live Nugget, and writes nothing", async () => {
    const a = await nugget("A");
    await expect(repo.create({ title: "Bad", nuggetIds: [a.id, "nope"] })).rejects.toThrow(
      SourceNotFoundError,
    );
    await nuggetRepo.delete(a.id);
    await expect(repo.create({ title: "Bad", nuggetIds: [a.id] })).rejects.toThrow(
      SourceNotFoundError,
    );
    expect(await repo.list()).toEqual([]);
  });

  test("the same Nugget twice in one Ingot is refused by the database", async () => {
    const a = await nugget("A");
    await expect(repo.create({ title: "Twice", nuggetIds: [a.id, a.id] })).rejects.toThrow();
    expect(await repo.list()).toEqual([]);
  });

  test("tags are the union of the live sources' tags", async () => {
    const a = await nugget("A", ["x", "y"]);
    const b = await nugget("B", ["y", "z"]);
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id, b.id] });
    expect(ingot.tags).toEqual(["x", "y", "z"]);
    await nuggetRepo.update(b.id, { tags: ["q"] });
    expect((await repo.getById(ingot.id))!.tags).toEqual(["x", "y", "q"]);
  });

  test("a trashed Nugget is flagged and its tags drop out; restoring brings both back", async () => {
    const a = await nugget("A", ["x"]);
    const b = await nugget("B", ["y"]);
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id, b.id] });
    await nuggetRepo.delete(b.id);
    let read = (await repo.getById(ingot.id))!;
    expect(read.sources.map((s) => s.state)).toEqual(["live", "trashed"]);
    expect(read.tags).toEqual(["x"]);

    await new SqliteTrashRepo().restore(b.id);
    read = (await repo.getById(ingot.id))!;
    expect(read.sources.map((s) => s.state)).toEqual(["live", "live"]);
    expect(read.tags).toEqual(["x", "y"]);
  });

  test("a purged Nugget leaves its source row, read back as missing", async () => {
    const a = await nugget("A");
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id] });
    await nuggetRepo.delete(a.id);
    await new SqliteTrashRepo().purge(a.id);
    expect((await repo.getById(ingot.id))!.sources).toEqual([
      { nuggetId: a.id, position: 0, state: "missing" },
    ]);
    // A resmelt can drop it.
    expect((await repo.setSources(ingot.id, []))!.sources).toEqual([]);
  });

  test("list returns live Ingots newest first, with counts and tags but no sources", async () => {
    const a = await nugget("A", ["x"]);
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const first = await repo.create({ title: "First", nuggetIds: [a.id] });
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));
    const second = await repo.create({ title: "Second", nuggetIds: [] });
    const gone = await repo.create({ title: "Gone", nuggetIds: [] });
    await repo.delete(gone.id);

    const list = await repo.list();
    expect(list.map((i) => i.title)).toEqual(["Second", "First"]);
    expect(list[1]).toMatchObject({ id: first.id, sourceCount: 1, tags: ["x"] });
    expect(list[0]).toMatchObject({ id: second.id, sourceCount: 0, tags: [] });
    expect("sources" in list[0]!).toBe(false);
  });

  test("update changes the title and description and sets updatedAt", async () => {
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const ingot = await repo.create({ title: "Old", nuggetIds: [] });
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));
    const updated = await repo.update(ingot.id, { title: "New", description: "d" });
    expect(updated).toMatchObject({ title: "New", description: "d" });
    expect(updated!.updatedAt).toBe("2026-01-02T00:00:00.000Z");
    expect(updated!.createdAt).toBe(ingot.createdAt);
    expect(await repo.update("missing", { title: "x" })).toBeNull();
  });

  test("setSources replaces the whole ordered list", async () => {
    const [a, b, c] = [await nugget("A"), await nugget("B"), await nugget("C")];
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id, b.id] });
    const reordered = await repo.setSources(ingot.id, [c.id, b.id, a.id]);
    expect(reordered!.sources.map((s) => s.nuggetId)).toEqual([c.id, b.id, a.id]);
    expect((await repo.setSources(ingot.id, [b.id]))!.sources.map((s) => s.nuggetId)).toEqual([
      b.id,
    ]);
  });

  test("setSources keeps an existing trashed or missing source, but refuses to add one", async () => {
    const [a, b, c] = [await nugget("A"), await nugget("B"), await nugget("C")];
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id, b.id] });
    await nuggetRepo.delete(a.id);
    await nuggetRepo.delete(b.id);
    await new SqliteTrashRepo().purge(b.id);
    // Reordering around the trashed (a) and purged (b) sources, and adding a live one, is fine.
    const kept = await repo.setSources(ingot.id, [b.id, c.id, a.id]);
    expect(kept!.sources.map((s) => [s.nuggetId, s.state])).toEqual([
      [b.id, "missing"],
      [c.id, "live"],
      [a.id, "trashed"],
    ]);
    // A trashed Nugget the Ingot never had can't be added.
    const d = await nugget("D");
    await nuggetRepo.delete(d.id);
    await expect(repo.setSources(ingot.id, [a.id, d.id])).rejects.toThrow(SourceNotFoundError);
  });

  test("setSources rejects a bad source and keeps the old list", async () => {
    const a = await nugget("A");
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id] });
    await expect(repo.setSources(ingot.id, ["nope"])).rejects.toThrow(SourceNotFoundError);
    expect((await repo.getById(ingot.id))!.sources.map((s) => s.nuggetId)).toEqual([a.id]);
    expect(await repo.setSources("missing", [a.id])).toBeNull();
  });

  test("delete soft-deletes: it vanishes from reads but its sources stay", async () => {
    const a = await nugget("A");
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id] });
    expect(await repo.delete(ingot.id)).toBe(true);
    expect(await repo.getById(ingot.id)).toBeNull();
    expect(await repo.list()).toEqual([]);
    expect(await repo.update(ingot.id, { title: "x" })).toBeNull();
    expect(await repo.setSources(ingot.id, [])).toBeNull();
    expect(await repo.delete(ingot.id)).toBe(false);
    expect(await repo.delete("missing")).toBe(false);

    const [row] = await db.select().from(ingots).where(eq(ingots.id, ingot.id));
    expect(row!.deletedAt).toBeString();
    expect(row!.deletionRootId).toBe(ingot.id);
    expect(
      await db.select().from(ingotSources).where(eq(ingotSources.ingotId, ingot.id)),
    ).toHaveLength(1);
  });

  test("the Trash sweep purges an expired Ingot together with its sources", async () => {
    const a = await nugget("A");
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id] });
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    await repo.delete(ingot.id);
    expect(await new SqliteTrashRepo().purgeExpired(new Date("2026-02-01T00:00:00.000Z"))).toBe(1);
    expect(await db.select().from(ingots)).toEqual([]);
    expect(await db.select().from(ingotSources)).toEqual([]);
  });

  test("hard-deleting an Ingot removes its source rows; the Nuggets stay", async () => {
    const a = await nugget("A");
    const ingot = await repo.create({ title: "T", nuggetIds: [a.id] });
    await db.delete(ingots).where(eq(ingots.id, ingot.id));
    expect(await db.select().from(ingotSources)).toEqual([]);
    expect(await db.select().from(nuggets).where(eq(nuggets.id, a.id))).toHaveLength(1);
  });
});
