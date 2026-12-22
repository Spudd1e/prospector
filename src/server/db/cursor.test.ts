import { expect, test } from "bun:test";
import { encodeCursor, pageAfter, type Position } from "./cursor";
import { InvalidCursorError } from "./errors";

const row = (id: string, updatedAt = "2026-01-01", group = 1): Position => ({ id, updatedAt, group });
const same = (r: Position) => r;

const walk = (rows: Position[], size: number) => {
  const seen: string[] = [];
  let cursor: string | undefined;
  do {
    const page = pageAfter(rows, same, size, cursor);
    seen.push(...page.items.map((r) => r.id));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return seen;
};

test("pages through ties and across the group boundary without gaps or repeats", () => {
  const rows = [
    row("a"),
    row("b"),
    row("c"),
    row("newer", "2026-02-01"),
    row("first", "2025-01-01", 0),
  ];
  expect(walk(rows, 2)).toEqual(["first", "newer", "c", "b", "a"]);
});

test("an exactly full last page has no next cursor", () => {
  expect(pageAfter([row("a"), row("b")], same, 2).nextCursor).toBeNull();
});

test.each(["nonsense", Buffer.from('{"a":1}').toString("base64url")])(
  "rejects the cursor %p",
  (cursor) => {
    expect(() => pageAfter([], same, 2, cursor)).toThrow(InvalidCursorError);
  },
);

test("rejects a cursor made under another scope", () => {
  const cursor = encodeCursor(row("b"), "one");
  expect(() => pageAfter([], same, 2, cursor, "two")).toThrow(InvalidCursorError);
});

test("a cursor stays valid after its row is gone", () => {
  const cursor = encodeCursor(row("b"));
  expect(pageAfter([row("a"), row("c")], same, 5, cursor).items.map((r) => r.id)).toEqual(["a"]);
});
