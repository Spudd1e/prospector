import type { NuggetQuery } from "@/types";

// What the smelt page asks for: opened from a Vein it lists that Vein, and a search or tag filter
// covers every Vein with that one's matches first. Opened from elsewhere it covers everything.
export function smeltQuery(veinId: string | null, text: string, tags: string[] = []): NuggetQuery {
  const q = text.trim();
  const filter = { ...(q && { q }), ...(tags.length > 0 && { tags: tags.join(",") }) };
  if (!veinId) return filter;
  return q || tags.length > 0 ? { ...filter, currentVeinId: veinId } : { veinId };
}

// The smelt page's address; the Vein and tag filters live in it.
export function smeltPath(veinId: string | null, tags: string[] = []): string {
  const params = new URLSearchParams(tags.map((tag) => ["tag", tag]));
  if (veinId) params.set("vein", veinId);
  const query = params.toString();
  return query ? `/smelt?${query}` : "/smelt";
}

type Identified = { id: string };

// A later batch, without any row already shown (one edited between batches can come back).
export function appendNew<T extends Identified>(shown: T[], more: T[]): T[] {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...more.filter((item) => !ids.has(item.id))];
}

export const toggleItem = <T extends Identified>(chosen: T[], item: T): T[] =>
  chosen.some((c) => c.id === item.id)
    ? chosen.filter((c) => c.id !== item.id)
    : [...chosen, item];

// The Nuggets for `ids`, in that order; any no longer listed are left out.
export function inOrderOf<T extends Identified>(ids: string[], items: T[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
