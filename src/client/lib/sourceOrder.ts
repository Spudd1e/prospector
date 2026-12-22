// Ordering helpers for smelting: the Nuggets chosen for an Ingot, and (later) its sources.

// Adds the id at the end of the selection, or takes it out if it is already there.
export const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

// Moves the item at `from` to position `to`, shifting the others. An index outside the list
// leaves it unchanged, so the first item's "up" and the last one's "down" do nothing.
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < list.length;
  if (!inRange(from) || !inRange(to) || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

// The list with `added` after it, skipping any id already there.
export const appendUnique = (ids: string[], added: string[]): string[] => [
  ...ids,
  ...added.filter((id, i) => !ids.includes(id) && added.indexOf(id) === i),
];
