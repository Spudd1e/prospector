import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { resetDb } from "../../../test/helpers";
import { ParentNotFoundError } from "../../errors";
import { SqliteShaftRepo } from "./shaft";
import { SqliteVeinRepo } from "./vein";
import { SqliteNuggetRepo } from "./nugget";
import { db } from "./client";
import { nuggets } from "./schema";
import { eq } from "drizzle-orm";

const shafts = new SqliteShaftRepo();
const repo = new SqliteVeinRepo();
const nuggetRepo = new SqliteNuggetRepo();
let shaftId: string;

beforeEach(async () => {
  await resetDb();
  shaftId = (await shafts.create({ title: "Shaft" }))!.id;
});
afterEach(() => setSystemTime());

describe("SqliteVeinRepo", () => {
  test("create returns the vein with generated fields", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    expect(vein).toMatchObject({ title: "Vein", shaftId, kind: "vein" });
    expect(vein!.id).toBeString();
    expect(vein!.createdAt).toBe(vein!.updatedAt);
  });

  test("create rejects an unknown shaftId (foreign key)", async () => {
    await expect(
      repo.create({ title: "Orphan", shaftId: "missing" }),
    ).rejects.toThrow();
  });

  test("getById returns the vein, or null when missing", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    expect(await repo.getById(vein!.id)).toEqual(vein);
    expect(await repo.getById("missing")).toBeNull();
  });

  test("listVeins returns veins across all shafts", async () => {
    const other = (await shafts.create({ title: "Other" }))!.id;
    await repo.create({ title: "A", shaftId });
    await repo.create({ title: "B", shaftId: other });
    const titles = (await repo.listVeins()).map((v) => v.title).sort();
    expect(titles).toEqual(["A", "B"]);
  });

  test("listByShaftId only returns that shaft's veins", async () => {
    const other = (await shafts.create({ title: "Other" }))!.id;
    await repo.create({ title: "A", shaftId });
    await repo.create({ title: "B", shaftId: other });
    const list = await repo.listByShaftId(shaftId);
    expect(list.map((v) => v.title)).toEqual(["A"]);
    expect(await repo.listByShaftId("missing")).toEqual([]);
  });

  test("update changes the title and bumps updatedAt", async () => {
    setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const vein = await repo.create({ title: "Vein", shaftId });
    setSystemTime(new Date("2026-01-02T00:00:00.000Z"));

    const updated = await repo.update(vein!.id, { title: "Renamed" });

    expect(updated).toEqual({
      ...vein!,
      title: "Renamed",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  test("update with a new shaftId moves the vein", async () => {
    const other = (await shafts.create({ title: "Other" }))!.id;
    const vein = await repo.create({ title: "Vein", shaftId });

    await repo.update(vein!.id, { shaftId: other });

    expect(await repo.listByShaftId(shaftId)).toEqual([]);
    expect((await repo.listByShaftId(other)).map((v) => v.id)).toEqual([vein!.id]);
  });

  test("update to an unknown shaftId throws ParentNotFoundError and changes nothing", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });

    await expect(repo.update(vein!.id, { shaftId: "missing" })).rejects.toThrow(
      ParentNotFoundError,
    );
    expect(await repo.getById(vein!.id)).toEqual(vein);
  });

  test("update returns null for a missing id", async () => {
    expect(await repo.update("missing", { title: "X" })).toBeNull();
  });

  test("delete trashes the vein and its nuggets, leaving the shaft live", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    const nugget = await nuggetRepo.create({ title: "N", content: "", tags: [], veinId: vein!.id });

    expect(await repo.delete(vein!.id)).toBe(true);

    const [row] = await db
      .select({ deletionRootId: nuggets.deletionRootId })
      .from(nuggets)
      .where(eq(nuggets.id, nugget!.id));
    expect(row!.deletionRootId).toBe(vein!.id);
    expect(await repo.getById(vein!.id)).toBeNull();
    expect(await repo.listVeins()).toEqual([]);
    expect(await repo.listByShaftId(shaftId)).toEqual([]);
    expect(await nuggetRepo.getById(nugget!.id)).toBeNull();
    expect(await shafts.getById(shaftId)).not.toBeNull();
    expect(await repo.delete(vein!.id)).toBe(false);
  });

  test("delete leaves a sibling vein's nuggets live", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    const sibling = await repo.create({ title: "Sibling", shaftId });
    const kept = await nuggetRepo.create({ title: "K", content: "", tags: [], veinId: sibling!.id });

    await repo.delete(vein!.id);

    expect(await nuggetRepo.getById(kept!.id)).not.toBeNull();
  });

  test("a nugget already in the Trash keeps its own root", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    const earlier = await nuggetRepo.create({ title: "N", content: "", tags: [], veinId: vein!.id });
    await nuggetRepo.delete(earlier!.id);

    await repo.delete(vein!.id);

    const [row] = await db
      .select({ deletionRootId: nuggets.deletionRootId })
      .from(nuggets)
      .where(eq(nuggets.id, earlier!.id));
    expect(row!.deletionRootId).toBe(earlier!.id);
  });

  test("a trashed vein can't be updated or given new nuggets", async () => {
    const vein = await repo.create({ title: "Vein", shaftId });
    await repo.delete(vein!.id);

    expect(await repo.update(vein!.id, { title: "X" })).toBeNull();
    await expect(
      nuggetRepo.create({ title: "N", content: "", tags: [], veinId: vein!.id }),
    ).rejects.toThrow(ParentNotFoundError);
  });
});
