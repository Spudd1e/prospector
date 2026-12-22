import { parseBreadcrumbPath, parseVaultPath } from "./breadcrumbPath";

export const SIDEBAR_FILTERS = ["all", "nuggets", "ingots"] as const;
export type SidebarFilter = (typeof SIDEBAR_FILTERS)[number];

export const parseFilter = (raw: string | null): SidebarFilter =>
  SIDEBAR_FILTERS.find((f) => f === raw) ?? "all";

// The filter to use once `pathname` is opened: "all" if the chosen one would hide it.
export function filterForPath(filter: SidebarFilter, pathname: string): SidebarFilter {
  const hidden =
    (filter === "nuggets" && parseVaultPath(pathname).inVault) ||
    (filter === "ingots" && parseBreadcrumbPath(pathname).shaftId !== null);
  return hidden ? "all" : filter;
}
