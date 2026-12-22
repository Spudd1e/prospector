import { InvalidCursorError } from "./errors";

// Keyset pagination for any node list. Rows are ordered by group (lowest first), then most
// recently updated, then id. The cursor holds the last row's position, not a row count, so rows
// created, edited or deleted between requests never make an untouched row repeat or go missing.

export type Position = { group: number; updatedAt: string; id: string };

const descending = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

export const comparePositions = (a: Position, b: Position): number =>
  a.group - b.group || descending(a.updatedAt, b.updatedAt) || descending(a.id, b.id);

// `scope` names whatever decides the groups: a cursor only means something under the same one.
export const encodeCursor = ({ group, updatedAt, id }: Position, scope = ""): string =>
  Buffer.from(JSON.stringify([group, updatedAt, id, scope])).toString("base64url");

/** Throws InvalidCursorError for anything encodeCursor didn't make with this `scope`. */
export function decodeCursor(cursor: string, scope = ""): Position {
  try {
    const [group, updatedAt, id, madeFor] = JSON.parse(Buffer.from(cursor, "base64url").toString());
    if (typeof group === "number" && typeof updatedAt === "string" && typeof id === "string" && madeFor === scope) {
      return { group, updatedAt, id };
    }
  } catch {
    // Not base64 JSON: reported below.
  }
  throw new InvalidCursorError();
}

/** The `size` rows after `cursor`, and the cursor for the rest (null when there is none). */
export function pageAfter<T>(
  rows: T[],
  positionOf: (row: T) => Position,
  size: number,
  cursor?: string,
  scope = "",
): { items: T[]; nextCursor: string | null } {
  const after = cursor ? decodeCursor(cursor, scope) : null;
  const rest = rows
    .filter((row) => !after || comparePositions(positionOf(row), after) > 0)
    .sort((a, b) => comparePositions(positionOf(a), positionOf(b)));
  const items = rest.slice(0, size);
  return {
    items,
    nextCursor: rest.length > size ? encodeCursor(positionOf(items[items.length - 1]!), scope) : null,
  };
}
