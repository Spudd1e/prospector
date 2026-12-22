// The theme preference: where it is kept (a store), what is shown at first paint (a cache),
// and which of the two wins. A shell with somewhere else to keep it passes its own.

import {
  DEFAULT_THEME,
  PALETTE_STORAGE_KEY,
  THEME_CHOICES,
  applyPalette,
  type Palette,
  type ThemeChoice,
} from "./palette";

export interface PreferenceStore {
  // null when the store holds no theme.
  loadTheme(): Promise<ThemeChoice | null>;
  saveTheme(theme: ThemeChoice): Promise<void>;
}

// Synchronous, so the theme is known before the first render.
export interface ThemeCache {
  read(): ThemeChoice | null;
  write(theme: ThemeChoice): void;
}

// The palette that matches the device's light or dark setting, for the "device" choice.
export interface DeviceTheme {
  read(): Palette;
  // Returns a function that stops listening.
  subscribe(listener: () => void): () => void;
}

export function browserDeviceTheme(
  matchMedia = (query: string) => window.matchMedia(query),
): DeviceTheme {
  const darkQuery = () => {
    try {
      return matchMedia("(prefers-color-scheme: dark)");
    } catch {
      return null;
    }
  };
  return {
    // Plain light when the setting can't be read.
    read: () => (darkQuery()?.matches ? "plain-dark" : "plain-light"),
    subscribe(listener) {
      const query = darkQuery();
      query?.addEventListener("change", listener);
      return () => query?.removeEventListener("change", listener);
    },
  };
}

type PaletteStorage = Pick<Storage, "getItem" | "setItem">;

// Looked up on each use: reading `window.localStorage` itself throws when storage is blocked.
const browserStorage = (): PaletteStorage => window.localStorage;

function readStored(storage: () => PaletteStorage): ThemeChoice | null {
  const value = storage().getItem(PALETTE_STORAGE_KEY);
  return THEME_CHOICES.find((c) => c === value) ?? null;
}

export function localStorageStore(storage = browserStorage): PreferenceStore {
  return {
    loadTheme: async () => readStored(storage),
    saveTheme: async (theme) => storage().setItem(PALETTE_STORAGE_KEY, theme),
  };
}

export function localStorageCache(storage = browserStorage): ThemeCache {
  return {
    read() {
      try {
        return readStored(storage);
      } catch {
        return null;
      }
    },
    write(theme) {
      try {
        storage().setItem(PALETTE_STORAGE_KEY, theme);
      } catch {
        // Storage can be blocked (private windows); the theme then lasts for this visit only.
      }
    },
  };
}

export type ThemePreference = ReturnType<typeof createThemePreference>;

export function createThemePreference({
  store = localStorageStore(),
  cache = localStorageCache(),
  apply = applyPalette as (palette: Palette) => void,
  device = browserDeviceTheme(),
} = {}) {
  let current = cache.read() ?? DEFAULT_THEME;
  let picked = false;
  let saving = Promise.resolve();
  let unwatch = () => {};
  const listeners = new Set<() => void>();

  const applyCurrent = () => apply(current === "device" ? device.read() : current);

  const show = (theme: ThemeChoice) => {
    current = theme;
    applyCurrent();
    listeners.forEach((listener) => listener());
  };

  return {
    current: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // Applies the cached theme at once, then the stored one if it arrives.
    async start() {
      applyCurrent();
      unwatch = device.subscribe(() => {
        if (current === "device") applyCurrent();
      });
      try {
        const stored = await store.loadTheme();
        // A theme picked during the load is newer than what was loaded.
        if (stored === null || picked) return;
        cache.write(stored);
        show(stored);
      } catch {
        // The cached theme stays.
      }
    },
    stop: () => unwatch(),
    choose(theme: ThemeChoice) {
      picked = true;
      cache.write(theme);
      show(theme);
      // One save at a time, so the store ends up with the last choice.
      saving = saving
        .then(() => store.saveTheme(theme))
        .catch(() => {
          // The choice still applies for this visit.
        });
      return saving;
    },
  };
}
