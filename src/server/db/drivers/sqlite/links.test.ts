import { beforeEach, describe, expect, test } from "bun:test";
import { resetDb } from "../../../test/helpers";
import { db } from "./client";
import { nuggetLinks } from "./schema";
import { SqliteLinkRepo } from "./links";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteTrashRepo } from "./trash";
import { SqliteVeinRepo } from "./vein";

const links = new SqliteLinkRepo();
const repo = new SqliteNuggetRepo();
const trash = new SqliteTrashRepo();
const linkTo = (id: string) => `[x](/shafts/s/veins/v/nuggets/${id})`;
let shaftId: string;
let veinId: string;

const make = async (title: string, content = "") =>
  (await repo.create({ title, content, tags: [], veinId }))!;
const outgoing = async (id: string) => (await links.get(id))!.outgoing;
const incoming = async (id: string) => (await links.get(id))!.incoming.map((l) => l.title);

beforeEach(async () => {
  await resetDb();
  shaftId = (await new SqliteShaftRepo().create({ title: "Shaft" }))!.id;
  veinId = (await new SqliteVeinRepo().create({ title: "Vein", shaftId }))!.id;
});

describe("SqliteLinkRepo", () => {
  test("a created Nugget's links are indexed once each, in the order written", async () => {
    const a = await make("A");
    const b = await make("B");
    const toB = linkTo(b.id);
    const source = await make("Source", `${toB} ${linkTo(a.id)} ${toB}`);

    expect(await outgoing(source.id)).toEqual([
      { id: b.id, state: "live", title: "B", veinId, shaftId },
      { id: a.id, state: "live", title: "A", veinId, shaftId },
    ]);
    expect(await incoming(b.id)).toEqual(["Source"]);
  });

  test("a content edit replaces the links; other edits keep them", async () => {
    const a = await make("A");
    const b = await make("B");
    const source = await make("Source", linkTo(a.id));

    await repo.update(source.id, { title: "Renamed" });
    expect(await incoming(a.id)).toEqual(["Renamed"]);

    await repo.update(source.id, { content: linkTo(b.id) });
    expect((await outgoing(source.id)).map((l) => l.id)).toEqual([b.id]);
    expect(await incoming(a.id)).toEqual([]);
  });

  test("a target is trashed, live again after a restore, and missing after a purge", async () => {
    const target = await make("Target");
    const source = await make("Source", linkTo(target.id));

    await repo.delete(target.id);
    expect(await outgoing(source.id)).toEqual([{ id: target.id, state: "trashed", title: "Target" }]);
    expect(await links.get(target.id)).toBeNull();

    await trash.restore(target.id);
    expect((await outgoing(source.id))[0]!.state).toBe("live");

    await repo.delete(target.id);
    await trash.purge(target.id);
    expect(await outgoing(source.id)).toEqual([{ id: target.id, state: "missing" }]);
  });

  test("trashing a whole Vein counts for its Nuggets as targets and sources", async () => {
    const veinRepo = new SqliteVeinRepo();
    const other = (await veinRepo.create({ title: "Other", shaftId }))!;
    const target = await make("Target");
    const outside = (await repo.create({
      title: "Outside",
      content: linkTo(target.id),
      tags: [],
      veinId: other.id,
    }))!;
    await make("Inside", linkTo(outside.id));

    await veinRepo.delete(veinId);
    expect((await outgoing(outside.id))[0]!.state).toBe("trashed");
    expect(await incoming(outside.id)).toEqual([]);
  });

  test("a trashed source is left out of incoming links, and its rows go with a purge", async () => {
    const target = await make("Target");
    const source = await make("Source", linkTo(target.id));

    await repo.delete(source.id);
    expect(await incoming(target.id)).toEqual([]);

    await trash.purge(source.id);
    expect(await db.select().from(nuggetLinks)).toEqual([]);
  });
});
