// Which set of theme tokens (styles/globals.css) is active, applied as classes on <html>, and
// the theme choices that lead to one. Where the choice is kept is themePreference.ts.

export const PALETTES = ["forge", "plain-dark", "plain-light"] as const;
export type Palette = (typeof PALETTES)[number];

// What the user picks: a palette, or "device" to follow the device's light or dark setting.
export const THEME_CHOICES = ["device", ...PALETTES] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const DEFAULT_THEME: ThemeChoice = "device";

// What the theme setting shows for each choice. The swatches are literal colours because
// they preview a palette other than the active one.
export const THEME_OPTIONS: {
  id: ThemeChoice;
  label: string;
  swatches: [string, string, string, string];
}[] = [
  // Half Plain light, half Plain dark.
  { id: "device", label: "Match device", swatches: ["#f3f4f6", "#ffffff", "#121316", "#1a1c20"] },
  { id: "forge", label: "Forge", swatches: ["#14110e", "#1e1915", "#c8923a", "#e8742a"] },
  { id: "plain-dark", label: "Plain dark", swatches: ["#121316", "#1a1c20", "#23262b", "#e39b2d"] },
  { id: "plain-light", label: "Plain light", swatches: ["#f3f4f6", "#ffffff", "#eef0f3", "#e39b2d"] },
];
export const PALETTE_STORAGE_KEY = "prospector.palette";

// Anything that isn't a known choice falls back to the default.
export function parseThemeChoice(value: unknown): ThemeChoice {
  return THEME_CHOICES.find((c) => c === value) ?? DEFAULT_THEME;
}

// Forge and Plain dark are dark palettes: they also carry `dark` so Tailwind's `dark:`
// variants (used by the shadcn components) apply.
export function paletteClasses(palette: Palette): string[] {
  return palette === "plain-light"
    ? [`palette-${palette}`]
    : [`palette-${palette}`, "dark"];
}

export function applyPalette(palette: Palette, root: HTMLElement = document.documentElement) {
  root.classList.remove(...PALETTES.map((p) => `palette-${p}`), "dark");
  root.classList.add(...paletteClasses(palette));
}
