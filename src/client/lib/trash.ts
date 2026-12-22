import type { TrashEntry } from "@/types";

// Wording for the Trash list, from the TrashEntry the API returns.

// Where the record was, outermost first: "Workshop Mine / Smelting Notes". A Shaft has no parent.
export function locationLabel(entry: TrashEntry): string {
  return entry.ancestors.length === 0
    ? "Top level"
    : entry.ancestors.map((a) => a.title).join(" / ");
}

// What was deleted with the record: "Deleted with 3 items", or null when it was alone.
export function contentsLabel(entry: TrashEntry): string | null {
  const n = entry.descendantCount;
  if (n <= 0) return null;
  return `Deleted with ${n} ${n === 1 ? "item" : "items"}`;
}

// Shown when a restore is refused because the record's parent is still in the Trash (409). The
// API's own message names the parent by id; the entry knows its title. Only records deleted
// directly are listed: if the Shaft was deleted, its Vein went with it and isn't an entry, so the
// message names the nearest ancestor that is one (`listedIds` are the ids in the list).
export function restoreBlockedMessage(entry: TrashEntry, listedIds: readonly string[]): string {
  const listed = new Set(listedIds);
  const parent = [...entry.ancestors].reverse().find((a) => listed.has(a.id));
  return parent
    ? `Restore the ${parent.kind} "${parent.title}" first.`
    : "Restore its parent first.";
}

export function kindLabel(kind: TrashEntry["kind"]): string {
  return kind === "shaft"
    ? "Shaft"
    : kind === "vein"
      ? "Vein"
      : kind === "ingot"
        ? "Ingot"
        : "Nugget";
}
