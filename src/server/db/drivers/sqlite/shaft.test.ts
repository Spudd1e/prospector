import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { eq } from "drizzle-orm";
import { resetDb } from "../../../test/helpers";
import { ParentNotFoundError } from "../../errors";
import { db } from "./client";
import { nuggets, shafts, veins } from "./schema";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteVeinRepo } from "./vein";

const repo = new SqliteShaftRepo();
const veinRepo = new SqliteVeinRepo();
const nuggetRepo = new SqliteNuggetRepo();
const nuggetInput = (veinId: string) => ({ title: "N", content: "", tags: [], veinId });

// The soft-delete columns, which the repositories never return.
async function trashState(table: typeof shafts | typeof veins | typeof nuggets, id: string) {
  const [row] = await db
    .select({ deletedAt: table.deletedAt, deletionRootId: table.deletionRootId })
    .from(table)
    .where(eq(table.id, id));
  return row!;
}

beforeEach(resetDb);
afterEach(() => setSystemTime());

describe("SqliteShaftRepo", () => {
  test("create returns the shaft with generated fields", async () => {
    const shaft = await repo.create({ title: "Main" });
    expect(shaft).toMatchObject({ title: "Main", kind: "shaft" });
    expect(shaft!.id).toBeString();
    expect(shaft!.createdAt).toBe(shaft!.updatedAt);
    expect(Number.isNaN(Date.parse(shaft!.createdAt))).toBe(false);
  });

  test("create generates unique ids", async () => {
    const a = await repo.create({ title: "A" });
    const b = await repo.create({ title: "B" });
    expect(a!.id).not.toBe(b!.id);
  });

  test("getById returns the shaft, or null when missing", async () => {
    const shaft = await repo.create({ title: "Main" });
    expect(await repo.getById(shaft!.id)).toEqual(shaft);
    expect(await repo.getById("missing")).toBeNull();
  });

  test("listShafts returns all shafts", async () => {
    expect(await repo.listShafts()).toEqual([]);
    await repo.create({ title: "A" });
    await repo.create({ title: "B" });
    const titles = (await repo.listShafts()).map((s) => s.title).sort();
    expect(titles).toEqual(["A", "B"]);
  });

  test("update changes the title and bumps updatedAt", async () => {
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const shaft = await repo.create({ title: "Main" });
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));

    const updated = await repo.update(shaft!.id, { title: "Renamed" });

    expect(updated).toEqual({
      ...shaft!,
      title: "Renamed",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(await repo.getById(shaft!.id)).toEqual(updated);
  });

  test("update with no fields still bumps updatedAt", async () => {
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const shaft = await repo.create({ title: "Main" });
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));

    const updated = await repo.update(shaft!.id, {});

    expect(updated).toEqual({ ...shaft!, updatedAt: "2026-01-02T00:00:00.000Z" });
  });

  test("update returns null for a missing id", async () => {
    expect(await repo.update("missing", { title: "X" })).toBeNull();
  });

  test("delete trashes the shaft, its veins and their nuggets under one root", async () => {
    setSystemTime(new Date("2026-01-03T00:00:00.000Z"));
    const shaft = await repo.create({ title: "Main" });
    const vein = await veinRepo.create({ title: "V", shaftId: shaft!.id });
    const nugget = await nuggetRepo.create(nuggetInput(vein!.id));

    expect(await repo.delete(shaft!.id)).toBe(true);

    const trashed = { deletedAt: "2026-01-03T00:00:00.000Z", deletionRootId: shaft!.id };
    expect(await trashState(shafts, shaft!.id)).toEqual(trashed);
    expect(await trashState(veins, vein!.id)).toEqual(trashed);
    expect(await trashState(nuggets, nugget!.id)).toEqual(trashed);

    expect(await repo.getById(shaft!.id)).toBeNull();
    expect(await repo.listShafts()).toEqual([]);
    expect(await veinRepo.getById(vein!.id)).toBeNull();
    expect(await nuggetRepo.getById(nugget!.id)).toBeNull();
  });

  test("delete returns false for a missing or already-deleted shaft", async () => {
    const shaft = await repo.create({ title: "Main" });
    expect(await repo.delete("missing")).toBe(false);
    expect(await repo.delete(shaft!.id)).toBe(true);
    expect(await repo.delete(shaft!.id)).toBe(false);
  });

  test("a nugget already in the Trash keeps its own deletion root", async () => {
    const shaft = await repo.create({ title: "Main" });
    const vein = await veinRepo.create({ title: "V", shaftId: shaft!.id });
    const earlier = await nuggetRepo.create(nuggetInput(vein!.id));
    await nuggetRepo.delete(earlier!.id);

    await repo.delete(shaft!.id);

    expect((await trashState(nuggets, earlier!.id)).deletionRootId).toBe(earlier!.id);
  });

  test("delete leaves other shafts' veins and nuggets live", async () => {
    const shaft = await repo.create({ title: "Main" });
    const other = await repo.create({ title: "Other" });
    const otherVein = await veinRepo.create({ title: "OV", shaftId: other!.id });
    const otherNugget = await nuggetRepo.create(nuggetInput(otherVein!.id));

    await repo.delete(shaft!.id);

    expect(await veinRepo.getById(otherVein!.id)).not.toBeNull();
    expect(await nuggetRepo.getById(otherNugget!.id)).not.toBeNull();
  });

  test("a vein already in the Trash keeps its own root and time for itself and its nuggets", async () => {
    setSystemTime(new Date("2026-01-03T00:00:00.000Z"));
    const shaft = await repo.create({ title: "Main" });
    const vein = await veinRepo.create({ title: "V", shaftId: shaft!.id });
    const nugget = await nuggetRepo.create(nuggetInput(vein!.id));
    await veinRepo.delete(vein!.id);
    setSystemTime(new Date("2026-01-04T00:00:00.000Z"));

    await repo.delete(shaft!.id);

    const earlier = { deletedAt: "2026-01-03T00:00:00.000Z", deletionRootId: vein!.id };
    expect(await trashState(veins, vein!.id)).toEqual(earlier);
    expect(await trashState(nuggets, nugget!.id)).toEqual(earlier);
  });

  test("a trashed shaft can't be updated or given new veins", async () => {
    const shaft = await repo.create({ title: "Main" });
    const other = await repo.create({ title: "Other" });
    const vein = await veinRepo.create({ title: "V", shaftId: other!.id });
    await repo.delete(shaft!.id);

    expect(await repo.update(shaft!.id, { title: "X" })).toBeNull();
    await expect(veinRepo.create({ title: "New", shaftId: shaft!.id })).rejects.toThrow(
      ParentNotFoundError,
    );
    await expect(veinRepo.update(vein!.id, { shaftId: shaft!.id })).rejects.toThrow(
      ParentNotFoundError,
    );
    expect((await veinRepo.getById(vein!.id))!.shaftId).toBe(other!.id);
  });
});
