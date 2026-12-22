import { expect, test } from "bun:test";
import { isMac, isQuickJumpKey, moveSelection, resultLocation, shortcutHint } from "./quickJump";

test.each([
  ["MacIntel", "⌘K"],
  ["Win32", "Ctrl+K"],
  ["Linux x86_64", "Ctrl+K"],
  ["", "Ctrl+K"],
])("on %p the shortcut hint is %p", (platform, hint) => {
  expect(shortcutHint(isMac(platform))).toBe(hint);
});

test("moveSelection stops at either end", () => {
  expect(moveSelection(0, -1, 3)).toBe(0);
  expect(moveSelection(0, 1, 3)).toBe(1);
  expect(moveSelection(2, 1, 3)).toBe(2);
  expect(moveSelection(0, 1, 0)).toBe(0);
});

test("resultLocation names the path for each kind", () => {
  const base = { id: "1", title: "t", snippet: "" };
  expect(resultLocation({ ...base, kind: "shaft" })).toBe("");
  expect(resultLocation({ ...base, kind: "vein", shaftTitle: "Rust" })).toBe("Rust");
  expect(resultLocation({ ...base, kind: "nugget", shaftTitle: "Rust", veinTitle: "Basics" })).toBe(
    "Rust › Basics",
  );
  expect(resultLocation({ ...base, kind: "ingot" })).toBe("Vault");
});

test("isQuickJumpKey takes ⌘K on a Mac and Ctrl+K elsewhere", () => {
  const key = { key: "k", code: "KeyK", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };

  expect(isQuickJumpKey({ ...key, metaKey: true }, true)).toBe(true);
  expect(isQuickJumpKey({ ...key, ctrlKey: true }, true)).toBe(false);
  expect(isQuickJumpKey({ ...key, ctrlKey: true, key: "K" }, false)).toBe(true);
  expect(isQuickJumpKey({ ...key, metaKey: true }, false)).toBe(false);
  expect(isQuickJumpKey({ ...key, ctrlKey: true, shiftKey: true }, false)).toBe(false);
  expect(isQuickJumpKey(key, false)).toBe(false);
  expect(isQuickJumpKey({ ...key, ctrlKey: true, key: "л" }, false)).toBe(true);
  // A Latin layout that puts another letter on that key, such as Dvorak.
  expect(isQuickJumpKey({ ...key, ctrlKey: true, key: "t" }, false)).toBe(false);
});
