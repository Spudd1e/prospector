import type { NuggetSummary } from "@/types";

// Filtering, sorting and the remembered sort choice for a Vein's Nugget list.

export const SORTS = ["updated", "title"] as const;
export type NuggetSort = (typeof SORTS)[number];

export const SORT_LABELS: Record<NuggetSort, string> = {
  updated: "Recently updated",
  title: "Title",
};

export const DEFAULT_SORT: NuggetSort = "updated";
export const SORT_STORAGE_KEY = "prospector.nuggetSort";

type SortStorage = Pick<Storage, "getItem" | "setItem">;

export function parseSort(value: unknown): NuggetSort {
  return SORTS.find((s) => s === value) ?? DEFAULT_SORT;
}

export function loadSort(storage?: SortStorage): NuggetSort {
  try {
    return parseSort((storage ?? window.localStorage).getItem(SORT_STORAGE_KEY));
  } catch {
    return DEFAULT_SORT;
  }
}

export function saveSort(sort: NuggetSort, storage?: SortStorage) {
  try {
    (storage ?? window.localStorage).setItem(SORT_STORAGE_KEY, sort);
  } catch {
    // Blocked storage: the choice lasts for this visit only.
  }
}

const time = (iso: string) => new Date(iso).getTime();

// A sorted copy: most recently updated first, or by title (case-insensitive, then id so the
// order is stable).
export function sortNuggets(nuggets: NuggetSummary[], sort: NuggetSort): NuggetSummary[] {
  const byTitle = (a: NuggetSummary, b: NuggetSummary) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id);
  return [...nuggets].sort(
    sort === "title"
      ? byTitle
      : (a, b) => time(b.updatedAt) - time(a.updatedAt) || byTitle(a, b),
  );
}

// The Nuggets among `ids` (all of them when null), sorted.
export function visibleNuggets(
  nuggets: NuggetSummary[],
  ids: ReadonlySet<string> | null,
  sort: NuggetSort,
): NuggetSummary[] {
  return sortNuggets(ids ? nuggets.filter((n) => ids.has(n.id)) : nuggets, sort);
}
