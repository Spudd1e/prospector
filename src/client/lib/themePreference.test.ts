import { describe, expect, test } from "bun:test";
import { PALETTE_STORAGE_KEY, type Palette, type ThemeChoice } from "./palette";
import {
  browserDeviceTheme,
  createThemePreference,
  localStorageCache,
  localStorageStore,
  type PreferenceStore,
} from "./themePreference";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage = {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
  };
  return () => storage;
}

const blocked = (): never => {
  throw new Error("blocked");
};

function fakeDevice(initial: Palette) {
  let palette = initial;
  let listener = () => {};
  return {
    read: () => palette,
    subscribe: (next: () => void) => {
      listener = next;
      return () => {
        listener = () => {};
      };
    },
    change(next: Palette) {
      palette = next;
      listener();
    },
  };
}

function setup(cached: ThemeChoice | null, store: Partial<PreferenceStore> = {}) {
  const cache = localStorageCache(fakeStorage(cached ? { [PALETTE_STORAGE_KEY]: cached } : {}));
  const applied: Palette[] = [];
  const device = fakeDevice("plain-dark");
  const theme = createThemePreference({
    device,
    store: { loadTheme: async () => null, saveTheme: async () => {}, ...store },
    cache,
    apply: (p) => applied.push(p),
  });
  return { theme, cache, applied, device };
}

describe("localStorage store", () => {
  test("round-trips a saved theme", async () => {
    const storage = fakeStorage();
    await localStorageStore(storage).saveTheme("plain-light");
    expect(await localStorageStore(storage).loadTheme()).toBe("plain-light");
    expect(localStorageCache(storage).read()).toBe("plain-light");
  });

  test("round-trips Match device", async () => {
    const storage = fakeStorage();
    await localStorageStore(storage).saveTheme("device");
    expect(await localStorageStore(storage).loadTheme()).toBe("device");
    expect(localStorageCache(storage).read()).toBe("device");
  });

  test("holds no theme when nothing or garbage is stored", async () => {
    expect(await localStorageStore(fakeStorage()).loadTheme()).toBeNull();
    expect(await localStorageStore(fakeStorage({ [PALETTE_STORAGE_KEY]: "nope" })).loadTheme()).toBeNull();
  });

  test("rejects when storage is blocked, while the cache stays quiet", async () => {
    await expect(localStorageStore(blocked).loadTheme()).rejects.toThrow("blocked");
    await expect(localStorageStore(blocked).saveTheme("forge")).rejects.toThrow("blocked");
    expect(localStorageCache(blocked).read()).toBeNull();
    expect(() => localStorageCache(blocked).write("forge")).not.toThrow();
  });
});

describe("theme precedence", () => {
  test("applies the cached theme before the load finishes", () => {
    const { theme, applied } = setup("plain-light", { loadTheme: () => new Promise(() => {}) });
    void theme.start();
    expect(applied).toEqual(["plain-light"]);
  });

  test("a different stored theme wins and is cached", async () => {
    const { theme, cache, applied } = setup("plain-light", { loadTheme: async () => "plain-dark" });
    await theme.start();
    expect(applied).toEqual(["plain-light", "plain-dark"]);
    expect(theme.current()).toBe("plain-dark");
    expect(cache.read()).toBe("plain-dark");
  });

  test("an empty store or a failed load leaves the cached theme", async () => {
    const loads = [
      async () => null,
      async () => {
        throw new Error("load failed");
      },
    ];
    for (const loadTheme of loads) {
      const { theme, cache } = setup("plain-light", { loadTheme });
      await theme.start();
      expect(theme.current()).toBe("plain-light");
      expect(cache.read()).toBe("plain-light");
    }
  });

  test("a theme picked during a load beats the loaded one", async () => {
    let finish!: (theme: ThemeChoice) => void;
    const { theme, cache } = setup(null, {
      loadTheme: () => new Promise<ThemeChoice>((resolve) => (finish = resolve)),
    });
    const started = theme.start();
    await theme.choose("plain-light");
    finish("plain-dark");
    await started;
    expect(theme.current()).toBe("plain-light");
    expect(cache.read()).toBe("plain-light");
  });

  test("with nothing cached, starts matching the device", () => {
    const { theme, applied } = setup(null);
    void theme.start();
    expect(theme.current()).toBe("device");
    expect(applied).toEqual(["plain-dark"]);
  });

  test("a theme picked before start is kept over the stored one", async () => {
    const { theme } = setup(null, { loadTheme: async () => "plain-dark" });
    await theme.choose("plain-light");
    await theme.start();
    expect(theme.current()).toBe("plain-light");
  });

  test("subscribers hear of loaded and chosen themes until they unsubscribe", async () => {
    const { theme } = setup(null, { loadTheme: async () => "plain-dark" });
    const seen: ThemeChoice[] = [];
    const unsubscribe = theme.subscribe(() => seen.push(theme.current()));
    await theme.start();
    await theme.choose("plain-light");
    unsubscribe();
    await theme.choose("forge");
    expect(seen).toEqual(["plain-dark", "plain-light"]);
  });

  test("the store ends up with the last of two quick choices", async () => {
    let stored: ThemeChoice | null = null;
    const { theme } = setup(null, {
      // The first save is slower than the second.
      saveTheme: async (next) => {
        if (next === "plain-dark") await Bun.sleep(10);
        stored = next;
      },
    });
    await Promise.all([theme.choose("plain-dark"), theme.choose("plain-light")]);
    expect<ThemeChoice | null>(stored).toBe("plain-light");
  });

  test("a failed save keeps the chosen theme",async () => {
    const { theme, cache, applied } = setup(null, {
      saveTheme: async () => {
        throw new Error("save failed");
      },
    });
    await theme.choose("plain-light");
    expect(applied).toEqual(["plain-light"]);
    expect(theme.current()).toBe("plain-light");
    expect(cache.read()).toBe("plain-light");
  });
});

describe("matching the device", () => {
  test("follows the device only while Match device is the choice", async () => {
    const { theme, applied, device } = setup(null);
    await theme.start();
    device.change("plain-light");
    await theme.choose("forge");
    device.change("plain-dark");
    await theme.choose("device");
    device.change("plain-light");
    expect(applied).toEqual(["plain-dark", "plain-light", "forge", "plain-dark", "plain-light"]);
  });

  test("reads the browser's setting, and Plain light when it can't be read", () => {
    const matching = (matches: boolean) => () => ({ matches }) as MediaQueryList;
    expect(browserDeviceTheme(matching(true)).read()).toBe("plain-dark");
    expect(browserDeviceTheme(matching(false)).read()).toBe("plain-light");
    expect(browserDeviceTheme(blocked).read()).toBe("plain-light");
    expect(() => browserDeviceTheme(blocked).subscribe(() => {})).not.toThrow();
  });
});
