import { useEffect, useRef, type KeyboardEvent } from "react";
import { ACTION_LABEL, type TreeAction } from "./treeActions";

const MENU_WIDTH = 176;
const ITEM_HEIGHT = 32;
const MENU_PADDING = 8;

// The action menu of one tree row, shown at a point (under its `…` button, or where the pointer
// was for a right-click). Arrow keys move, Enter picks, Escape or a click elsewhere closes it.
export function TreeRowMenu({
  label,
  x,
  y,
  actions,
  onSelect,
  onClose,
}: {
  label: string;
  x: number;
  y: number;
  actions: TreeAction[];
  onSelect: (action: TreeAction) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The parent passes a new `onClose` each render; the listener below must not re-run for it.
  const close = useRef(onClose);
  close.current = onClose;
  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    items()[0]?.focus();
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close.current();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      list[(n + list.length) % list.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      onClose();
    }
  };

  // Keep the whole menu on screen: shift it left or up when the point is near an edge.
  const height = actions.length * ITEM_HEIGHT + MENU_PADDING;
  const left = Math.max(MENU_PADDING, Math.min(x, window.innerWidth - MENU_WIDTH - MENU_PADDING));
  const top = Math.max(MENU_PADDING, Math.min(y, window.innerHeight - height - MENU_PADDING));

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      style={{ left, top, width: MENU_WIDTH }}
      className="bg-popover text-popover-foreground border-border fixed z-50 flex flex-col rounded-md border p-1 shadow-plate"
    >
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          onClick={() => onSelect(action)}
          className="hover:bg-accent focus-visible:bg-accent flex h-8 items-center rounded-sm px-2 text-left text-sm outline-none"
        >
          {ACTION_LABEL[action]}
        </button>
      ))}
    </div>
  );
}
