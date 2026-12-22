import { createContext, useContext, useSyncExternalStore } from "react";
import type { ThemePreference } from "./themePreference";

// Provided by the entry point, which chooses where the theme is kept.
export const ThemeContext = createContext<ThemePreference | null>(null);

export function useTheme() {
  const preference = useContext(ThemeContext);
  if (!preference) throw new Error("ThemeContext is missing");
  const theme = useSyncExternalStore(preference.subscribe, preference.current);
  return [theme, preference.choose] as const;
}
