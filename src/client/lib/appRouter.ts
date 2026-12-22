import { createBrowserRouter, createMemoryRouter, type RouteObject } from "react-router-dom";

declare global {
  interface Window {
    // "memory" for a host whose page address is not an app path, such as a bundled file. Set by
    // whatever hosts the page, before the client bundle loads.
    PROSPECTOR_ROUTER?: string;
  }
}

/** The address bar's path by default. In memory, the app starts on "/" whatever the page's address. */
export function createAppRouter(routes: RouteObject[]) {
  return window.PROSPECTOR_ROUTER === "memory"
    ? createMemoryRouter(routes)
    : createBrowserRouter(routes);
}
