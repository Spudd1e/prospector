// The sidebar's per-device layout: width, collapsed state and which tree nodes are expanded.
// Pure helpers; the storage itself is read and written in `useSidebarLayout`.

export const MIN_WIDTH = 200;
export const MAX_WIDTH = 480;
export const DEFAULT_WIDTH = 280;
export const KEY_STEP = 16;

export const clampWidth = (width: number) =>
  Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

export type StoredLayout = { width: number; collapsed: boolean };

// Anything unreadable falls back to the defaults; an out-of-range width is clamped.
export function parseLayout(raw: string | null): StoredLayout {
  const fallback = { width: DEFAULT_WIDTH, collapsed: false };
  if (!raw) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return fallback;
    const { width, collapsed } = v as Record<string, unknown>;
    return {
      width:
        typeof width === "number" && Number.isFinite(width) ? clampWidth(width) : DEFAULT_WIDTH,
      collapsed: collapsed === true,
    };
  } catch {
    return fallback;
  }
}

export function parseExpanded(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}

// What a key press on the resize handle does to the width; null for other keys.
export function widthForKey(width: number, key: string): number | null {
  if (key === "ArrowLeft") return clampWidth(width - KEY_STEP);
  if (key === "ArrowRight") return clampWidth(width + KEY_STEP);
  return null;
}

// Local storage can be missing or throw (private windows, blocked site data): never let it break the UI.
export const readStored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
export const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The UI works without storage.
  }
};
