import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useNavigate, NavLink } from "react-router-dom";
import { ChevronRight, Ellipsis, FileText, Folder, Pickaxe, Flame, Tag } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import { NuggetService } from "@/client/services/nugget.service";
import { ShaftService } from "@/client/services/shaft.service";
import { VeinService } from "@/client/services/vein.service";
import { NuggetDetailsDialog } from "@/client/Views/components/NuggetDetailsDialog";
import { ShaftDialog } from "@/client/Views/components/ShaftDialog";
import { VeinDialog } from "@/client/Views/components/VeinDialog";
import type { Nugget, NuggetSummary, Shaft, Vein } from "@/types";
import {
  activeKeyFor,
  buildRows,
  pathExpandKeys,
  treeKeyAction,
  type NodeKind,
  type TreeItem,
  type TreeStatus,
} from "./treeModel";
import {
  MAX_WIDTH,
  MIN_WIDTH,
  parseExpanded,
  readStored,
  widthForKey,
  writeStored,
} from "./sidebarLayout";
import { parseBreadcrumbPath } from "./breadcrumbPath";
import { SIDEBAR_FILTERS, filterForPath, parseFilter } from "./sidebarFilter";
import { TreeRowMenu } from "./TreeRowMenu";
import { VaultSection } from "./VaultSection";
import { actionsFor, canDrop, type DragItem, type TreeAction } from "./treeActions";
import type { SidebarLayout } from "./useSidebarLayout";

const EXPANDED_KEY = "prospector.sidebar.expanded";
const FILTER_KEY = "prospector.sidebar.filter";
const FILTER_LABEL = { all: "All", nuggets: "Nuggets", ingots: "Ingots" } as const;

const KIND_ICON = {
  shaft: <Pickaxe className="text-highlight size-3.5 shrink-0" />,
  vein: <Folder className="text-heat size-3.5 shrink-0" />,
  nugget: <FileText className="text-ok size-3.5 shrink-0" />,
} satisfies Record<NodeKind, React.ReactNode>;

const enc = encodeURIComponent;
const veinPath = (shaftId: string, veinId: string) =>
  `/shafts/${enc(shaftId)}/veins/${enc(veinId)}`;
const nuggetPath = (shaftId: string, veinId: string, nuggetId: string) =>
  `${veinPath(shaftId, veinId)}/nuggets/${enc(nuggetId)}`;

// What the row menu or a drop is acting on, and (for a Nugget) its full record once fetched.
type RowMenuState = { key: string; x: number; y: number };
type DialogState = { action: TreeAction; key: string; nugget?: Nugget };

const indent = (level: number) => ({
  paddingLeft: `${8 + (level - 1) * 18}px`,
});

// "vein:abc:1" is the kind "vein" and the id "abc:1": split on the first colon only.
const splitKey = (key: string) => {
  const i = key.indexOf(":");
  return { kind: key.slice(0, i), id: key.slice(i + 1) };
};

// The persistent tree of the mine: Shafts, their Veins and their Nuggets. Levels load lazily and
// reload each time they are expanded; the path to the open page is expanded and the deepest node
// highlighted; it refetches whenever the page does (the location key changes after a save, a
// restore or a create) and keeps what it shows if a refresh fails.
export function Sidebar({ layout }: { layout: SidebarLayout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const treeRef = useRef<HTMLDivElement>(null);

  const [shafts, setShafts] = useState<LoadResult<Shaft[]> | null>(null);
  const [veins, setVeins] = useState<Record<string, LoadResult<Vein[]>>>({});
  const [nuggets, setNuggets] = useState<Record<string, LoadResult<NuggetSummary[]>>>({});
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() =>
    parseExpanded(readStored(EXPANDED_KEY)),
  );
  useEffect(() => writeStored(EXPANDED_KEY, JSON.stringify([...expanded])), [expanded]);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  // The path is applied from the start too, so a direct load doesn't flash the hidden state.
  const [filter, setFilter] = useState(() =>
    filterForPath(parseFilter(readStored(FILTER_KEY)), location.pathname),
  );
  useEffect(() => writeStored(FILTER_KEY, filter), [filter]);
  // Only when a page is opened, so a filter chosen while on a page it hides is kept.
  useEffect(() => setFilter((f) => filterForPath(f, location.pathname)), [location.pathname]);
  const showMine = filter !== "ingots";
  // Bumped by Try again so a retry runs through the refresh effect.
  const [attempt, setAttempt] = useState(0);

  // The effects read the latest of these without depending on them.
  const latest = useRef({ expanded, veins, nuggets });
  latest.current = { expanded, veins, nuggets };
  // Which Shaft each Vein was last listed under, to tell "deleted or moved" from "not loaded yet".
  const veinOwner = useRef<Record<string, string>>({});

  // Per-key request order: a response that is no longer the newest request for its key is
  // dropped, so an older answer never overwrites a newer one. Nothing is applied after unmount.
  const requests = useRef(new Map<string, number>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const begin = useCallback((key: string) => {
    const n = (requests.current.get(key) ?? 0) + 1;
    requests.current.set(key, n);
    return () => mounted.current && requests.current.get(key) === n;
  }, []);

  const loadShafts = useCallback(async () => {
    const isLatest = begin("shafts");
    const result = await ShaftService.loadShafts();
    if (isLatest()) setShafts((prev) => keepLastGood(prev, result));
  }, [begin]);
  const loadVeinsOf = useCallback(
    async (id: string) => {
      const isLatest = begin(`shaft:${id}`);
      const result = await ShaftService.loadVeins(id);
      if (!isLatest()) return;
      if (result.status === "ok") for (const v of result.data) veinOwner.current[v.id] = id;
      setVeins((prev) => ({ ...prev, [id]: keepLastGood(prev[id], result) }));
    },
    [begin],
  );
  const loadNuggetsOf = useCallback(
    async (id: string) => {
      const isLatest = begin(`vein:${id}`);
      const result = await NuggetService.loadVeinNuggets(id);
      if (isLatest())
        setNuggets((prev) => ({
          ...prev,
          [id]: keepLastGood(prev[id], result),
        }));
    },
    [begin],
  );
  const loadNode = useCallback(
    (key: string) => {
      const { kind, id } = splitKey(key);
      if (kind === "shaft") void loadVeinsOf(id);
      if (kind === "vein") void loadNuggetsOf(id);
    },
    [loadVeinsOf, loadNuggetsOf],
  );

  // Refresh the Shafts and every expanded node whenever the page does.
  useEffect(() => {
    void loadShafts();
    for (const key of latest.current.expanded) loadNode(key);
  }, [location.key, attempt, loadShafts, loadNode]);

  // A node's children load each time it is expanded (the cached ones stay on screen meanwhile),
  // and the first time they are needed.
  const previouslyExpanded = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const before = previouslyExpanded.current;
    previouslyExpanded.current = expanded;
    for (const key of expanded) {
      const { kind, id } = splitKey(key);
      const cached = kind === "shaft" ? latest.current.veins[id] : latest.current.nuggets[id];
      if (!before.has(key) || cached === undefined) loadNode(key);
    }
  }, [expanded, loadNode]);

  // The path to the open page is always expanded (without collapsing anything else).
  const activeKey = activeKeyFor(location.pathname);
  useEffect(() => {
    const keys = pathExpandKeys(location.pathname);
    setExpanded((prev) => (keys.every((k) => prev.has(k)) ? prev : new Set([...prev, ...keys])));
    if (activeKey) setFocusedKey(activeKey);
  }, [location.pathname, activeKey]);

  // Forget expanded nodes that no longer exist (deleted, or moved out of the list that held them),
  // so their children aren't requested forever.
  useEffect(() => {
    const gone = (key: string) => {
      const { kind, id } = splitKey(key);
      if (kind === "shaft") return shafts?.status === "ok" && !shafts.data.some((s) => s.id === id);
      const owner = veinOwner.current[id];
      const list = owner ? veins[owner] : undefined;
      return list?.status === "ok" && !list.data.some((v) => v.id === id);
    };
    const dead = [...expanded].filter(gone);
    if (dead.length) setExpanded((prev) => new Set([...prev].filter((k) => !dead.includes(k))));
  }, [shafts, veins, expanded]);

  const rows = useMemo(
    () =>
      buildRows({
        shafts: shafts?.status === "ok" ? shafts.data : [],
        veins,
        nuggets,
        expanded,
        activeKey,
      }),
    [shafts, veins, nuggets, expanded, activeKey],
  );
  const itemKeys = rows.filter((r) => r.type === "item").map((r) => r.key);
  // Roving tabindex: one row is in the tab order.
  const tabKey = focusedKey && itemKeys.includes(focusedKey) ? focusedKey : (itemKeys[0] ?? null);

  const setOpen = (key: string, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });

  // Row actions: the menu, the dialogs it opens (the same ones as on the pages), and drag and drop.
  const here = parseBreadcrumbPath(location.pathname);
  const [menu, setMenu] = useState<RowMenuState | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const dragItem = useRef<DragItem | null>(null);

  const itemOf = (key: string) =>
    rows.find((r): r is TreeItem => r.type === "item" && r.key === key);
  const shaftIdOf = (item: TreeItem) => parseBreadcrumbPath(item.to).shaftId ?? "";
  const veinRecord = (id: string) =>
    Object.values(veins)
      .flatMap((r) => (r.status === "ok" ? r.data : []))
      .find((v) => v.id === id);

  // A new location key refetches the tree and the page behind it.
  const refresh = () =>
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true },
    );
  const goOrRefresh = (to: string | null) => (to ? navigate(to, { replace: true }) : refresh());

  const veinChanged = (vein?: Vein) => {
    // The open page sits under a Vein that moved to another Shaft: follow it.
    const followed = vein && here.veinId === vein.id && here.shaftId !== vein.shaftId;
    goOrRefresh(
      followed
        ? here.nuggetId
          ? nuggetPath(vein.shaftId, vein.id, here.nuggetId)
          : veinPath(vein.shaftId, vein.id)
        : null,
    );
  };
  const nuggetSaved = (nugget: Nugget, shaftId: string) =>
    goOrRefresh(here.nuggetId === nugget.id ? nuggetPath(shaftId, nugget.veinId, nugget.id) : null);

  const closeMenu = useCallback(() => setMenu(null), []);

  const openMenu = (key: string, x: number, y: number) => {
    setActionError(null);
    setFocusedKey(key);
    setMenu({ key, x, y });
  };

  const runAction = async (action: TreeAction, key: string) => {
    setMenu(null);
    const item = itemOf(key);
    if (!item) return;
    if (action === "new-nugget") {
      const result = await NuggetService.createNugget(item.id);
      if (!result.ok) return setActionError(result.error);
      setOpen(key, true);
      return navigate(nuggetPath(shaftIdOf(item), item.id, result.nugget.id), {
        state: { newNugget: true },
      });
    }
    if (item.kind === "nugget") {
      // The details dialog needs the whole Nugget (tags, dates), not the list's summary.
      const nugget = await NuggetService.getNugget(item.id);
      if (!nugget) return setActionError("The Nugget could not be loaded.");
      return setDialog({ action, key, nugget: nugget as Nugget });
    }
    if (action === "new-vein") setOpen(key, true);
    setDialog({ action, key });
  };

  const drop = async (target: TreeItem) => {
    const drag = dragItem.current;
    dragItem.current = null;
    setDropKey(null);
    if (!drag || !canDrop(drag, target)) return;
    setActionError(null);
    if (drag.kind === "vein") {
      const result = await VeinService.saveVein(drag.id, { shaftId: target.id });
      if (!result.ok) return setActionError(result.error);
      setOpen(target.key, true);
      veinChanged(result.vein);
    } else {
      const result = await NuggetService.saveNugget(drag.id, { veinId: target.id });
      if (!result.ok) return setActionError(result.error);
      setOpen(target.key, true);
      nuggetSaved(result.nugget, shaftIdOf(target));
    }
  };

  const focusRow = (key: string) => {
    setFocusedKey(key);
    treeRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]');
    const key = row?.dataset.key;
    if (key && (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey))) {
      e.preventDefault();
      const rect = row!.getBoundingClientRect();
      return openMenu(key, rect.left + 24, rect.bottom);
    }
    if (!key || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = treeKeyAction(rows, key, e.key);
    if (!action) return;
    e.preventDefault();
    if (action.focus) focusRow(action.focus);
    if (action.toggle) setOpen(action.toggle.key, action.toggle.open);
    if (action.navigate) navigate(action.navigate);
  };

  const renderDialog = () => {
    const item = itemOf(dialog!.key);
    if (!item) return null;
    const { action, nugget } = dialog!;
    const open = true;
    const onOpenChange = (next: boolean) => !next && setDialog(null);
    const confirmDeleteOnOpen = action === "delete";
    if (item.kind === "shaft") {
      if (action === "new-vein") {
        return (
          <VeinDialog
            shaftId={item.id}
            open={open}
            onOpenChange={onOpenChange}
            onChanged={refresh}
          />
        );
      }
      const shaft = shafts?.status === "ok" ? shafts.data.find((s) => s.id === item.id) : undefined;
      if (!shaft) return null;
      return (
        <ShaftDialog
          shaft={shaft}
          open={open}
          onOpenChange={onOpenChange}
          confirmDeleteOnOpen={confirmDeleteOnOpen}
          onChanged={refresh}
          onDeleted={() => goOrRefresh(here.shaftId === shaft.id ? "/home" : null)}
        />
      );
    }
    if (item.kind === "vein") {
      const vein = veinRecord(item.id);
      if (!vein) return null;
      return (
        <VeinDialog
          shaftId={vein.shaftId}
          vein={vein}
          open={open}
          onOpenChange={onOpenChange}
          confirmDeleteOnOpen={confirmDeleteOnOpen}
          onChanged={veinChanged}
          onDeleted={() =>
            goOrRefresh(here.veinId === vein.id ? `/shafts/${enc(vein.shaftId)}` : null)
          }
        />
      );
    }
    if (!nugget) return null;
    const shaftId = shaftIdOf(item);
    return (
      <NuggetDetailsDialog
        nugget={nugget}
        shaftId={shaftId}
        open={open}
        onOpenChange={onOpenChange}
        confirmDeleteOnOpen={confirmDeleteOnOpen}
        navigateAfter={false}
        onSaved={nuggetSaved}
        onDeleted={() =>
          goOrRefresh(here.nuggetId === nugget.id ? veinPath(shaftId, nugget.veinId) : null)
        }
      />
    );
  };

  return (
    <div
      className={cn("relative hidden shrink-0", !layout.collapsed && "md:flex")}
      style={{ width: layout.width }}
    >
      <aside
        aria-label="Sidebar"
        className="bg-sidebar text-sidebar-foreground border-sidebar-border flex min-w-0 flex-1 flex-col overflow-hidden border-r p-3"
      >
        <div role="group" aria-label="Show in sidebar" className="flex gap-1 pb-3">
          {SIDEBAR_FILTERS.map((value) => (
            <Button
              key={value}
              variant={filter === value ? "default" : "outline"}
              size="sm"
              className="min-w-0 flex-1 px-1"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {FILTER_LABEL[value]}
            </Button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {showMine && (
            <div className="mb-5">
              <h2
                id="sidebar-tree-title"
                className="font-heading text-muted-foreground px-2 pb-2 text-[11px] font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]"
              >
                The mine
              </h2>
              {shafts && shafts.status !== "ok" && (
                <div role="alert" className="flex flex-col items-start gap-2 px-2">
                  <p className="text-heat text-sm">The Shafts could not be loaded.</p>
                  <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
                    Try again
                  </Button>
                </div>
              )}
              {shafts?.status === "ok" && shafts.data.length === 0 && (
                <p className="text-muted-foreground px-2 text-sm">No Shafts yet.</p>
              )}
              {rows.length > 0 && (
                <div
                  ref={treeRef}
                  role="tree"
                  aria-labelledby="sidebar-tree-title"
                  className="flex flex-col gap-0.5"
                  onKeyDown={onKeyDown}
                >
                  {rows.map((row) =>
                    row.type === "status" ? (
                      <StatusLine key={row.key} row={row} />
                    ) : (
                      <TreeRowItem
                        key={row.key}
                        row={row}
                        tabbable={row.key === tabKey}
                        onFocus={() => setFocusedKey(row.key)}
                        onToggle={() => setOpen(row.key, !row.expanded)}
                        // The page that is already open stays as it is (no duplicate history entry).
                        onOpen={() => !row.active && navigate(row.to)}
                        dropTarget={dropKey === row.key}
                        onMenu={(x, y) => openMenu(row.key, x, y)}
                        onDragStart={() => {
                          const parent = row.parentKey ? splitKey(row.parentKey).id : null;
                          dragItem.current = { kind: row.kind, id: row.id, parentId: parent };
                        }}
                        onDragEnd={() => {
                          dragItem.current = null;
                          setDropKey(null);
                        }}
                        onDragOver={() =>
                          !!dragItem.current &&
                          canDrop(dragItem.current, { kind: row.kind, id: row.id })
                        }
                        onDragEnter={() => setDropKey(row.key)}
                        onDragLeave={() => setDropKey((k) => (k === row.key ? null : k))}
                        onDrop={() => void drop(row)}
                      />
                    ),
                  )}
                </div>
              )}
            </div>
          )}
          {filter !== "nuggets" && <VaultSection />}
          <div className="mt-5 flex flex-col gap-0.5">
            {[
              { to: "/tags", label: "Tags", Icon: Tag },
              { to: "/smelt", label: "Smelt", Icon: Flame },
            ].map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className="hover:bg-sidebar-accent/60 aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring/50 flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none focus-visible:ring-[3px]"
              >
                <Icon className="text-highlight size-3.5 shrink-0" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
        {actionError && (
          <p role="alert" className="text-heat px-2 pt-2 text-sm">
            {actionError}
          </p>
        )}
        {showMine && (
          <div className="px-2 pt-3">
            <ShaftDialog onChanged={refresh} className="w-full" />
          </div>
        )}
      </aside>
      {menu && itemOf(menu.key) && (
        <TreeRowMenu
          label={`Actions for ${itemOf(menu.key)!.title}`}
          x={menu.x}
          y={menu.y}
          actions={actionsFor(itemOf(menu.key)!.kind)}
          onSelect={(action) => void runAction(action, menu.key)}
          onClose={() => {
            closeMenu();
            focusRow(menu.key);
          }}
        />
      )}
      {dialog && renderDialog()}
      <ResizeHandle layout={layout} />
    </div>
  );
}

// The drag handle on the sidebar's right edge: drag, arrow keys, or double-click to reset.
function ResizeHandle({ layout }: { layout: SidebarLayout }) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={layout.width}
      tabIndex={0}
      className="hover:bg-sidebar-ring/40 focus-visible:bg-sidebar-ring/60 absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const left = ref.current?.parentElement?.getBoundingClientRect().left ?? 0;
        layout.setWidth(e.clientX - left);
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onDoubleClick={layout.resetWidth}
      onKeyDown={(e) => {
        const next = widthForKey(layout.width, e.key);
        if (next === null) return;
        e.preventDefault();
        layout.setWidth(next);
      }}
    />
  );
}

function TreeRowItem({
  row,
  tabbable,
  onFocus,
  onToggle,
  onOpen,
  dropTarget,
  onMenu,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onDrop,
}: {
  row: TreeItem;
  tabbable: boolean;
  onFocus: () => void;
  onToggle: () => void;
  onOpen: () => void;
  dropTarget: boolean;
  onMenu: (x: number, y: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  // True when the dragged row may drop here.
  onDragOver: () => boolean;
  onDragEnter: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
}) {
  return (
    <div
      role="treeitem"
      aria-labelledby={`tree-title-${row.key}`}
      draggable={row.kind !== "shaft"}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", row.key);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (!onDragOver()) return;
        e.preventDefault();
        onDragEnter();
      }}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      data-key={row.key}
      aria-level={row.level}
      aria-expanded={row.expandable ? row.expanded : undefined}
      aria-selected={row.active}
      aria-current={row.active ? "page" : undefined}
      tabIndex={tabbable ? 0 : -1}
      style={indent(row.level)}
      onFocus={onFocus}
      onClick={onOpen}
      className={cn(
        "group hover:bg-sidebar-accent/60 focus-visible:ring-sidebar-ring/50 flex min-h-9 cursor-pointer items-center gap-2 rounded-md pr-2 text-sm outline-none select-none focus-visible:ring-[3px]",
        row.active &&
          "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]",
        dropTarget && "ring-sidebar-ring ring-2",
      )}
    >
      {row.expandable ? (
        <span
          role="presentation"
          data-slot="tree-toggle"
          className="text-muted-foreground hover:text-sidebar-foreground flex size-5 shrink-0 items-center justify-center"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        >
          <ChevronRight
            className={cn("size-3.5 transition-transform", row.expanded && "rotate-90")}
          />
        </span>
      ) : (
        <span className="size-5 shrink-0" />
      )}
      {KIND_ICON[row.kind]}
      <span id={`tree-title-${row.key}`} className="min-w-0 flex-1 truncate">
        {row.title}
      </span>
      <button
        type="button"
        aria-label={`Actions for ${row.title}`}
        aria-haspopup="menu"
        tabIndex={tabbable ? 0 : -1}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          onMenu(rect.left, rect.bottom + 4);
        }}
        className="text-muted-foreground hover:text-sidebar-foreground focus-visible:ring-sidebar-ring/50 flex size-6 shrink-0 items-center justify-center rounded opacity-0 outline-none group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:ring-[3px]"
      >
        <Ellipsis className="size-4" />
      </button>
    </div>
  );
}

// A line under an expanded node while its children load, are missing or failed. It is a disabled
// tree item (a tree may only contain items), which the arrow keys skip; collapsing and expanding
// the parent again retries a failed load.
function StatusLine({ row }: { row: TreeStatus }) {
  // Nothing while loading: a line that is gone a moment later reads as a flash.
  if (row.status === "loading") return null;
  const text = {
    empty: row.parentKey.startsWith("shaft:") ? "No veins yet" : "No nuggets yet",
    failed: "Could not load. Collapse and expand to retry.",
  }[row.status];
  return (
    <div
      role="treeitem"
      aria-disabled="true"
      aria-level={row.level}
      style={indent(row.level + 1)}
      className="text-muted-foreground flex min-h-8 items-center text-xs"
    >
      {text}
    </div>
  );
}
