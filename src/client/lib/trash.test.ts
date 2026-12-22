import { describe, expect, test } from "bun:test";
import type { TrashEntry } from "@/types";
import { contentsLabel, kindLabel, locationLabel, restoreBlockedMessage } from "./trash";

const entry = (over: Partial<TrashEntry> = {}): TrashEntry => ({
  id: "n1",
  kind: "nugget",
  title: "Old log",
  deletedAt: "2026-12-05T10:00:00.000Z",
  ancestors: [
    { id: "s1", kind: "shaft", title: "Workshop Mine" },
    { id: "v1", kind: "vein", title: "Smelting Notes" },
  ],
  descendantCount: 0,
  ...over,
});

describe("locationLabel", () => {
  test("joins the ancestors, outermost first", () => {
    expect(locationLabel(entry())).toBe("Workshop Mine / Smelting Notes");
  });

  test("a Shaft is at the top level", () => {
    expect(locationLabel(entry({ kind: "shaft", ancestors: [] }))).toBe("Top level");
  });
});

describe("contentsLabel", () => {
  test("is null when nothing was deleted with it", () => {
    expect(contentsLabel(entry())).toBeNull();
  });

  test("counts what went with it", () => {
    expect(contentsLabel(entry({ descendantCount: 1 }))).toBe("Deleted with 1 item");
    expect(contentsLabel(entry({ descendantCount: 4 }))).toBe("Deleted with 4 items");
  });
});

describe("restoreBlockedMessage", () => {
  test("names the direct parent by kind and title when it is listed", () => {
    expect(restoreBlockedMessage(entry(), ["v1", "n1"])).toBe(
      'Restore the vein "Smelting Notes" first.',
    );
    expect(
      restoreBlockedMessage(
        entry({ kind: "vein", ancestors: [{ id: "s1", kind: "shaft", title: "Workshop Mine" }] }),
        ["s1"],
      ),
    ).toBe('Restore the shaft "Workshop Mine" first.');
  });

  test("names the nearest listed ancestor when the Vein went to the Trash with its Shaft", () => {
    // Only the Shaft was deleted directly, so the Vein has no entry of its own.
    expect(restoreBlockedMessage(entry(), ["s1", "n1"])).toBe(
      'Restore the shaft "Workshop Mine" first.',
    );
  });

  test("falls back when no ancestor is listed", () => {
    expect(restoreBlockedMessage(entry({ ancestors: [] }), [])).toBe("Restore its parent first.");
    expect(restoreBlockedMessage(entry(), ["n1"])).toBe("Restore its parent first.");
  });
});

describe("kindLabel", () => {
  test("capitalises the kind", () => {
    expect(kindLabel("shaft")).toBe("Shaft");
    expect(kindLabel("vein")).toBe("Vein");
    expect(kindLabel("nugget")).toBe("Nugget");
  });
});
