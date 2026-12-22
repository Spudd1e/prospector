/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { App } from "./App";
import { ThemeContext } from "./lib/themeContext";
import { createThemePreference } from "./lib/themePreference";

// Started before React's first render: the cached theme is applied at once, so the app never
// waits on the store to paint.
const theme = createThemePreference();
void theme.start();
// A hot reload makes a new preference; the old one must stop following the device.
import.meta.hot.dispose(() => theme.stop());

const elem = document.getElementById("root")!;
const app = (
  <StrictMode>
    <ThemeContext value={theme}>
      <App />
    </ThemeContext>
  </StrictMode>
);

// https://bun.com/docs/bundler/hot-reloading#import-meta-hot-data
type HotData = { root?: Root };
((import.meta.hot.data as HotData).root ??= createRoot(elem)).render(app);
