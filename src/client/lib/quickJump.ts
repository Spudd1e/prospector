import type { SearchResult } from "@/types";

export function resultPath({ kind, id, shaftId, veinId }: SearchResult): string {
  switch (kind) {
    case "shaft":
      return `/shafts/${id}`;
    case "vein":
      return `/shafts/${shaftId}/veins/${id}`;
    case "nugget":
      return `/shafts/${shaftId}/veins/${veinId}/nuggets/${id}`;
    case "ingot":
      return `/vault/${id}`;
  }
}

// Where a result lives: "Shaft › Vein", "Vault" for an Ingot, nothing for a Shaft.
export function resultLocation({ kind, shaftTitle, veinTitle }: SearchResult): string {
  if (kind === "ingot") return "Vault";
  return [shaftTitle, veinTitle].filter(Boolean).join(" › ");
}

// The selected row after ↑ or ↓; it stops at either end.
export function moveSelection(index: number, step: 1 | -1, count: number): number {
  return Math.max(0, Math.min(index + step, count - 1));
}

export const isMac = (platform: string) => /mac/i.test(platform);

// The shortcut as shown to the user.
export const shortcutHint = (mac: boolean) => (mac ? "⌘K" : "Ctrl+K");

type Keys = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

// ⌘K on a Mac, Ctrl+K elsewhere. A Mac's Ctrl+K stays with the editor, where it cuts to the end of
// the line.
export function isQuickJumpKey(e: Keys, mac: boolean): boolean {
  const modifier = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  // On a layout without Latin letters (Cyrillic, say) the K key types something else.
  const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === "k" : e.code === "KeyK";
  return modifier && !e.altKey && !e.shiftKey && k;
}
