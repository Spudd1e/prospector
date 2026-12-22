import { useEffect, useState } from "react";
import { DEFAULT_WIDTH, clampWidth, parseLayout, readStored, writeStored } from "./sidebarLayout";

const LAYOUT_KEY = "prospector.sidebar.layout";

// Width and collapsed state of the sidebar, remembered per device.
export function useSidebarLayout() {
  const [layout, setLayout] = useState(() => parseLayout(readStored(LAYOUT_KEY)));
  useEffect(() => writeStored(LAYOUT_KEY, JSON.stringify(layout)), [layout]);
  return {
    width: layout.width,
    collapsed: layout.collapsed,
    setWidth: (w: number) => setLayout((l) => ({ ...l, width: clampWidth(w) })),
    resetWidth: () => setLayout((l) => ({ ...l, width: DEFAULT_WIDTH })),
    toggle: () => setLayout((l) => ({ ...l, collapsed: !l.collapsed })),
  };
}

export type SidebarLayout = ReturnType<typeof useSidebarLayout>;
