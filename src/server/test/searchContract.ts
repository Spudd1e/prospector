// How search must behave on every storage driver. Each driver runs this from its own test file.
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import type { Nugget, NuggetCreateInput } from "@/types";
import type { StorageRepository } from "../db/repository";

export function describeSearchContract(
  name: string,
  storage: StorageRepository,
  reset: () => Promise<void>,
) {
  const at = (day: number) => setSystemTime(new Date(Date.UTC(2026, 0, day)));

  async function tree(title = "Shaft") {
    const shaft = (await storage.shafts.create({ title }))!;
    const vein = (await storage.veins.create({ title: "Vein", shaftId: shaft.id }))!;
    const add = async (input: Partial<NuggetCreateInput>) =>
      (await storage.nuggets.create({
        title: "Untitled",
        content: "",
        tags: [],
        veinId: vein.id,
        ...input,
      }))!;
    return { shaft, vein, add };
  }

  const search = (q: string, limit = 20) => storage.search.search(q, { limit });
  const ids = async (q: string, limit?: number) => (await search(q, limit)).map((r) => r.id);

  describe(`${name} search`, () => {
    beforeEach(reset);
    afterEach(() => setSystemTime());

    test("returns a Nugget with its snippet and where it lives", async () => {
      const { shaft, vein, add } = await tree("Rust");
      const nugget = await add({ title: "Borrowing", content: "# Rules\n\nOne **owner** at a time." });

      expect(await search("owner")).toEqual([
        {
          kind: "nugget",
          id: nugget.id,
          title: "Borrowing",
          snippet: "Rules One owner at a time.",
          shaftId: shaft.id,
          shaftTitle: "Rust",
          veinId: vein.id,
          veinTitle: "Vein",
        },
      ]);
    });

    test("finds nothing for a blank query or one with no words", async () => {
      const { add } = await tree();
      await add({ title: "anything - at all" });

      for (const q of ["", "   ", "- * ("]) expect(await search(q)).toEqual([]);
    });

    test("ignores case and accents", async () => {
      const { add } = await tree();
      const { id } = await add({ title: "Café Ünïcode" });

      for (const q of ["cafe unicode", "CAFÉ", "café"]) expect(await ids(q)).toEqual([id]);
    });

    test("needs every word, and matches only the last as a prefix", async () => {
      const { add } = await tree();
      const { id } = await add({ title: "Ownership rules", content: "borrow checker" });

      expect(await ids("owner")).toEqual([id]);
      expect(await ids("rules owner")).toEqual([id]);
      expect(await ids("checker ownership")).toEqual([id]);
      expect(await ids("owner rules")).toEqual([]);
      expect(await ids("ownership missing")).toEqual([]);
    });

    test("finds a hyphenated tag by either of its words", async () => {
      const { add } = await tree();
      const { id } = await add({ tags: ["rust-lang"] });

      for (const q of ["rust", "lang", "rust-lang"]) expect(await ids(q)).toEqual([id]);
    });

    test("reads operators and punctuation as text", async () => {
      const { add } = await tree();
      const { id } = await add({ title: "this OR that, NOT those", content: 'say "hi" (quietly) a-b' });

      for (const q of ["OR", "NOT those", '"hi"', "(quietly)", "a-b", "-that", "tha*", 'say "']) {
        expect(await ids(q)).toEqual([id]);
      }
      expect(await ids("this OR missing")).toEqual([]);
      expect(await ids("that NOT missing")).toEqual([]);
    });

    test("ranks a title match over a tags match over a content match", async () => {
      const { add } = await tree();
      const inContent = await add({ title: "gamma", content: "needle", tags: ["delta"] });
      const inTags = await add({ title: "gamma", content: "delta", tags: ["needle"] });
      const inTitle = await add({ title: "needle", content: "delta", tags: ["gamma"] });
      for (let i = 0; i < 5; i++) await add({ title: "filler", content: "filler text" });

      expect(await ids("needle")).toEqual([inTitle.id, inTags.id, inContent.id]);
    });

    test("puts the newest of equal matches first, and stops at the limit", async () => {
      const { add } = await tree();
      at(1);
      const older = await add({ title: "needle" });
      at(2);
      const newer = await add({ title: "needle" });

      expect(await ids("needle")).toEqual([newer.id, older.id]);
      expect(await ids("needle", 1)).toEqual([newer.id]);
    });

    test("follows changes to the title, tags and content", async () => {
      const { add } = await tree();
      const { id } = await add({ title: "alpha", content: "bravo", tags: ["charlie"] });

      await storage.nuggets.update(id, { title: "delta" });
      expect(await ids("alpha")).toEqual([]);
      expect(await ids("delta bravo charlie")).toEqual([id]);

      await storage.nuggets.update(id, { content: "echo", tags: ["foxtrot"] });
      expect(await ids("bravo")).toEqual([]);
      expect(await ids("charlie")).toEqual([]);
      expect(await ids("delta echo foxtrot")).toEqual([id]);
    });

    test("shows where a moved Nugget now lives", async () => {
      const { add } = await tree();
      const { id } = await add({ title: "needle" });
      const other = await tree("Other");

      await storage.nuggets.update(id, { veinId: other.vein.id });

      expect(await search("needle")).toMatchObject([
        { id, shaftId: other.shaft.id, shaftTitle: "Other", veinId: other.vein.id },
      ]);
    });

    const smelt = (title: string, description?: string) =>
      storage.ingots.create({ title, description, nuggetIds: [] });

    test("finds Shafts and Veins by title, a Vein with its Shaft", async () => {
      const shaft = (await storage.shafts.create({ title: "alpha mine" }))!;
      const vein = (await storage.veins.create({ title: "bravo seam", shaftId: shaft.id }))!;

      expect(await search("alpha")).toEqual([
        { kind: "shaft", id: shaft.id, title: "alpha mine", snippet: "" },
      ]);
      expect(await search("bravo")).toEqual([
        {
          kind: "vein",
          id: vein.id,
          title: "bravo seam",
          snippet: "",
          shaftId: shaft.id,
          shaftTitle: "alpha mine",
        },
      ]);
    });

    test("finds an Ingot by title or description, with no path", async () => {
      const ingot = await smelt("alpha guide", "All about **bravo**.");

      for (const q of ["alpha", "brav"]) {
        expect(await search(q)).toEqual([
          { kind: "ingot", id: ingot.id, title: "alpha guide", snippet: "All about bravo." },
        ]);
      }
    });

    // A word in many records scores almost nothing, so score alone would bury the name.
    test("returns an exact name first however many records mention the word", async () => {
      const { shaft, add } = await tree("needle");
      for (let i = 0; i < 8; i++) await add({ content: "needle needle needle" });

      expect((await ids("needle", 3))[0]).toBe(shaft.id);
    });

    test("keeps title matches within the limit, the exact title first", async () => {
      const { add } = await tree();
      const exact = await add({ title: "needle", content: "filler ".repeat(200) });
      const longer = [];
      for (let i = 0; i < 4; i++) longer.push((await add({ title: "needle notes" })).id);
      for (let i = 0; i < 4; i++) await add({ content: "needle ".repeat(20) });

      const found = await ids("needle", 3);
      expect(found[0]).toBe(exact.id);
      for (const id of found.slice(1)) expect(longer).toContain(id);
    });

    test("gives an Ingot with no description an empty snippet", async () => {
      await smelt("needle");

      expect(await search("needle")).toMatchObject([{ kind: "ingot", snippet: "" }]);
    });

    test("returns every kind from one query, up to the limit", async () => {
      const { add } = await tree("needle");
      const shaft = (await storage.shafts.create({ title: "other" }))!;
      await storage.veins.create({ title: "needle", shaftId: shaft.id });
      await add({ title: "needle" });
      await smelt("needle");

      expect((await search("needle")).map((r) => r.kind).sort()).toEqual([
        "ingot",
        "nugget",
        "shaft",
        "vein",
      ]);
      expect(await search("needle", 2)).toHaveLength(2);
    });

    test("follows renames and moves in the index and in paths", async () => {
      const { shaft, vein, add } = await tree("alpha");
      const nugget = await add({ title: "needle" });

      await storage.shafts.update(shaft.id, { title: "bravo" });
      await storage.veins.update(vein.id, { title: "charlie" });
      expect(await ids("alpha")).toEqual([]);
      expect(await ids("bravo")).toEqual([shaft.id]);
      expect(await ids("charlie")).toEqual([vein.id]);
      expect(await search("needle")).toMatchObject([
        { id: nugget.id, shaftTitle: "bravo", veinTitle: "charlie" },
      ]);

      const other = (await storage.shafts.create({ title: "delta" }))!;
      await storage.veins.update(vein.id, { shaftId: other.id });
      for (const q of ["needle", "charlie"]) {
        expect(await search(q)).toMatchObject([{ shaftId: other.id, shaftTitle: "delta" }]);
      }
    });

    test("follows changes to an Ingot's title and description", async () => {
      const { id } = await smelt("alpha", "bravo");

      await storage.ingots.update(id, { title: "charlie", description: "delta" });

      expect(await ids("alpha")).toEqual([]);
      expect(await ids("bravo")).toEqual([]);
      expect(await ids("charlie delta")).toEqual([id]);
    });

    test("hides trashed Shafts, Veins and Ingots until restored, and drops purged ones", async () => {
      const shaft = (await storage.shafts.create({ title: "needle shaft" }))!;
      const vein = (await storage.veins.create({ title: "needle vein", shaftId: shaft.id }))!;
      const ingot = await smelt("needle ingot");
      const all = [shaft.id, vein.id, ingot.id].sort();
      const found = async () => (await ids("needle")).sort();

      await storage.shafts.delete(shaft.id);
      await storage.ingots.delete(ingot.id);
      expect(await found()).toEqual([]);

      await storage.trash.restore(shaft.id);
      await storage.trash.restore(ingot.id);
      expect(await found()).toEqual(all);

      await storage.veins.delete(vein.id);
      expect(await found()).toEqual([shaft.id, ingot.id].sort());

      await storage.shafts.delete(shaft.id);
      await storage.ingots.delete(ingot.id);
      await storage.trash.purge(shaft.id);
      await storage.trash.purge(ingot.id);
      expect(await found()).toEqual([]);
    });

    const deletions: [string, (n: Nugget, shaftId: string) => Promise<[string, boolean]>][] = [
      ["Nugget", async (n) => [n.id, await storage.nuggets.delete(n.id)]],
      ["Vein", async (n) => [n.veinId, await storage.veins.delete(n.veinId)]],
      ["Shaft", async (_, shaftId) => [shaftId, await storage.shafts.delete(shaftId)]],
    ];

    describe.each(deletions)("a deleted %s", (_, remove) => {
      async function deleted() {
        const { shaft, add } = await tree();
        const nugget = await add({ title: "needle" });
        at(1);
        const [rootId] = await remove(nugget, shaft.id);
        return { nugget, rootId };
      }

      test("hides its Nuggets until restored", async () => {
        const { nugget, rootId } = await deleted();
        expect(await ids("needle")).toEqual([]);

        await storage.trash.restore(rootId);
        expect(await ids("needle")).toEqual([nugget.id]);
      });

      test("stays out of results when purged", async () => {
        const { rootId } = await deleted();
        await storage.trash.purge(rootId);
        expect(await ids("needle")).toEqual([]);
      });

      test("stays out of results when it expires", async () => {
        await deleted();
        await storage.trash.purgeExpired(new Date(Date.UTC(2026, 1, 1)));
        expect(await ids("needle")).toEqual([]);
      });
    });
  });
}
