import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { eq } from "drizzle-orm";
import { resetDb } from "../../../test/helpers";
import { ParentNotFoundError } from "../../errors";
import { db } from "./client";
import { nuggets, veins } from "./schema";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteVeinRepo } from "./vein";

const repo = new SqliteNuggetRepo();
let veinId: string;

const input = () => ({
  title: "Nugget",
  content: "# Hello",
  tags: ["a", "b"],
  veinId,
});

beforeEach(async () => {
  await resetDb();
  const shaft = await new SqliteShaftRepo().create({ title: "Shaft" });
  const vein = await new SqliteVeinRepo().create({
    title: "Vein",
    shaftId: shaft!.id,
  });
  veinId = vein!.id;
});
afterEach(() => setSystemTime());

describe("SqliteNuggetRepo", () => {
  test("create returns the nugget with generated fields", async () => {
    const nugget = await repo.create(input());
    expect(nugget).toMatchObject({ ...input(), kind: "nugget" });
    expect(nugget!.id).toBeString();
    expect(nugget!.createdAt).toBe(nugget!.updatedAt);
  });

  test("tags round-trip as an array", async () => {
    const nugget = await repo.create(input());
    const fetched = await repo.getById(nugget!.id);
    expect(fetched!.tags).toEqual(["a", "b"]);
  });

  test("create rejects an unknown veinId (foreign key)", async () => {
    await expect(
      repo.create({ ...input(), veinId: "missing" }),
    ).rejects.toThrow();
  });

  test("getById returns null when missing", async () => {
    expect(await repo.getById("missing")).toBeNull();
  });

  test("getByVeinId returns summaries (no content) for that vein only", async () => {
    const nugget = await repo.create({
      ...input(),
      content: "## Heading\n\nSome **bold** text",
      tags: ["a", "b"],
    });
    const list = await repo.getByVeinId(veinId);
    expect(list).toEqual([
      {
        id: nugget!.id,
        title: "Nugget",
        tags: ["a", "b"],
        updatedAt: nugget!.updatedAt,
        snippet: "Heading Some bold text",
      },
    ]);
    expect(await repo.getByVeinId("missing")).toEqual([]);
  });

  test("update changes the given fields and keeps the rest", async () => {
    const nugget = await repo.create(input());
    const updated = await repo.update(nugget!.id, { title: "Renamed" });
    expect(updated).toMatchObject({
      ...input(),
      title: "Renamed",
      id: nugget!.id,
    });
  });

  test("delete moves the nugget to the Trash and reports whether it was live", async () => {
    const nugget = await repo.create(input());
    expect(await repo.delete(nugget!.id)).toBe(true);
    expect(await repo.getById(nugget!.id)).toBeNull();
    expect(await repo.getByVeinId(veinId)).toEqual([]);
    expect(await repo.update(nugget!.id, { title: "X" })).toBeNull();
    expect(await repo.delete(nugget!.id)).toBe(false);

    // Still stored, marked as its own deletion root.
    const [row] = await db
      .select({ deletionRootId: nuggets.deletionRootId })
      .from(nuggets)
      .where(eq(nuggets.id, nugget!.id));
    expect(row!.deletionRootId).toBe(nugget!.id);
  });

  test("hard-deleting a vein cascades to its nuggets (used by Trash purge)", async () => {
    const nugget = await repo.create(input());
    await db.delete(veins).where(eq(veins.id, veinId));
    const rows = await db.select({ id: nuggets.id }).from(nuggets).where(eq(nuggets.id, nugget!.id));
    expect(rows).toEqual([]);
  });

  test("update returns null for a missing id", async () => {
    expect(await repo.update("missing", { title: "X" })).toBeNull();
  });

  test("update replaces tags and title, and tags round-trip as an array", async () => {
    const nugget = await repo.create(input());

    await repo.update(nugget!.id, { title: "T2", tags: ["c"] });

    expect(await repo.getById(nugget!.id)).toMatchObject({ title: "T2", tags: ["c"] });
  });

  test("update bumps updatedAt", async () => {
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const nugget = await repo.create(input());
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));

    const updated = await repo.update(nugget!.id, { content: "changed" });

    expect(updated!.createdAt).toBe("2026-01-01T00:00:00.000Z");
    expect(updated!.updatedAt).toBe("2026-01-02T00:00:00.000Z");
  });

  test("update with a new veinId moves the nugget", async () => {
    const other = await new SqliteVeinRepo().create({
      title: "Other",
      shaftId: (await new SqliteShaftRepo().create({ title: "S2" }))!.id,
    });
    const nugget = await repo.create(input());

    await repo.update(nugget!.id, { veinId: other!.id });

    expect(await repo.getByVeinId(veinId)).toEqual([]);
    expect((await repo.getByVeinId(other!.id)).map((n) => n.id)).toEqual([nugget!.id]);
  });

  test("update to an unknown veinId throws ParentNotFoundError and changes nothing", async () => {
    const nugget = await repo.create(input());

    await expect(repo.update(nugget!.id, { veinId: "missing" })).rejects.toThrow(
      ParentNotFoundError,
    );
    expect(await repo.getById(nugget!.id)).toEqual(nugget);
  });
});
