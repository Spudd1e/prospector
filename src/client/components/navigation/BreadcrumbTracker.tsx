import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronRight,
  Database,
  Folder,
  Pickaxe,
  FileText,
  PanelLeftClose,
  Layers,
  PanelLeftOpen,
} from "lucide-react";
import { ShaftService } from "../../services/shaft.service";
import { NuggetService } from "../../services/nugget.service";
import type { Shaft, Vein } from "../../../types/nodes.types";
import { parseBreadcrumbPath, parseVaultPath } from "./breadcrumbPath";
import { IngotService } from "../../services/ingot.service";
import { SettingsDialog } from "../settings/SettingsDialog";
import { TrashFlyover } from "../trash/TrashFlyover";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../ui/select";
import { isMac, shortcutHint } from "../../lib/quickJump";

// A segment's title by id. null (render nothing) while the first fetch for this id is in flight; the id
// once it has settled with no title (unknown or failed). The title is kept across refetches for the
// same id (location.key changes), and dropped when the id changes.
function useSegmentTitle(
  id: string | null,
  loadTitle: (id: string) => Promise<string | null>,
  refreshKey: string,
): string | null {
  const [state, setState] = useState<{ id: string; title: string | null } | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    loadTitle(id)
      .then((title) => {
        if (!cancelled) setState({ id, title });
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setState((prev) => (prev?.id === id ? prev : { id, title: null }));
      });
    return () => {
      cancelled = true;
    };
  }, [id, loadTitle, refreshKey]);

  if (!id || state?.id !== id) return null;
  return state.title ?? id;
}

const loadVeinTitle = async (id: string) =>
  ((await ShaftService.getVein(id)) as { title?: string } | null)?.title ?? null;
const loadNuggetTitle = async (id: string) =>
  ((await NuggetService.getNugget(id)) as { title?: string } | null)?.title ?? null;
// The Ingot's title comes from the Vault list (cheap: no sources).
const loadIngotTitle = async (id: string) => {
  const result = await IngotService.loadIngots();
  if (result.status !== "ok") return null;
  return result.data.find((i) => i.id === id)?.title ?? null;
};

// Not a search box of its own: using it opens quick jump, carrying over anything typed.
function HeaderSearch({ onSearch }: { onSearch: (query: string) => void }) {
  // Coming back to the window focuses the box again; that isn't the user asking to search.
  const windowLeft = useRef(false);
  const carryOver = (box: HTMLInputElement) => {
    const text = box.value;
    box.value = "";
    if (text) onSearch(text);
  };
  return (
    <Input
      aria-label="Search"
      aria-haspopup="dialog"
      autoComplete="off"
      placeholder={`Search… ${shortcutHint(isMac(navigator.platform))}`}
      className="h-8 w-36 px-2 text-xs sm:w-48 md:text-xs"
      // Not controlled: resetting the value while an input method is composing would break it.
      onChange={(e) => {
        if (!(e.nativeEvent as InputEvent).isComposing) carryOver(e.target);
      }}
      onCompositionEnd={(e) => carryOver(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "ArrowDown") return;
        e.preventDefault();
        onSearch("");
      }}
      onClick={() => onSearch("")}
      onFocus={() => {
        if (!windowLeft.current) onSearch("");
        windowLeft.current = false;
      }}
      onBlur={(e) => {
        // Still the active element, so it was the window that lost focus.
        windowLeft.current = document.activeElement === e.target;
      }}
    />
  );
}

export function BreadcrumbTracker({
  sidebarCollapsed,
  onSearch,
  onToggleSidebar,
}: {
  sidebarCollapsed: boolean;
  onSearch: (query: string) => void;
  onToggleSidebar: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { shaftId, veinId, nuggetId } = parseBreadcrumbPath(location.pathname);
  const { inVault, ingotId } = parseVaultPath(location.pathname);
  const ingotTitle = useSegmentTitle(ingotId, loadIngotTitle, location.key);

  const [shafts, setShafts] = useState<Shaft[]>([]);
  const [shaftsLoaded, setShaftsLoaded] = useState(false);
  const veinTitle = useSegmentTitle(veinId, loadVeinTitle, location.key);
  const nuggetTitle = useSegmentTitle(nuggetId, loadNuggetTitle, location.key);

  useEffect(() => {
    ShaftService.listShafts()
      .then((data) => {
        if (data && Array.isArray(data)) {
          setShafts(data as Shaft[]);
        }
      })
      .catch(console.error)
      .finally(() => setShaftsLoaded(true));
  }, [location.key]);

  // The current Shaft's Veins, for the Vein switcher.
  const [veins, setVeins] = useState<Vein[]>([]);
  useEffect(() => {
    setVeins([]);
    if (!shaftId) return;
    let cancelled = false;
    ShaftService.getVeinsByShaftId(shaftId)
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setVeins(data as Vein[]);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [shaftId, location.key]);

  // The current Vein's Nuggets, for the Nugget switcher.
  const [nuggets, setNuggets] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    setNuggets([]);
    if (!veinId) return;
    let cancelled = false;
    void NuggetService.loadVeinNuggets(veinId).then((result) => {
      if (!cancelled && result.status === "ok") setNuggets(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [veinId, location.key]);

  const shaftTitle = shaftId
    ? (shafts.find((s) => s.id === shaftId)?.title ?? (shaftsLoaded ? shaftId : null))
    : null;

  const shaftPath = shaftId ? `/shafts/${encodeURIComponent(shaftId)}` : "";
  const veinPath = veinId
    ? `${shaftPath}/veins/${encodeURIComponent(veinId)}`
    : "";

  // The deepest present level is the current page: rendered as text, not a link.
  const segmentLink =
    "hover:text-foreground truncate font-medium transition-colors";
  const currentSegment = "text-foreground font-medium truncate";

  return (
    <header className="sticky top-0 z-50 h-12 border-b border-border bg-card/80 backdrop-blur flex items-center justify-between px-4 text-sm select-none">
      <button
        type="button"
        aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
        aria-pressed={!sidebarCollapsed}
        onClick={onToggleSidebar}
        className="hidden md:flex mr-2 size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        {sidebarCollapsed ? (
          <PanelLeftOpen className="size-4" />
        ) : (
          <PanelLeftClose className="size-4" />
        )}
      </button>
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-muted-foreground"
      >
        {/* Root Workspace Home */}
        <Link
          to="/home"
          className="flex items-center gap-1 hover:text-foreground transition-colors shrink-0 font-medium"
        >
          <Database className="w-4 h-4 text-highlight" />
          <span className="hidden sm:inline">Prospector</span>
        </Link>

        <ChevronRight className="w-4 h-4 text-muted-foreground/60 shrink-0" />

        {location.pathname === "/smelt" || location.pathname === "/tags" ? (
          <span className="text-foreground font-medium truncate" aria-current="page">
            {location.pathname === "/smelt" ? "Smelt" : "Tags"}
          </span>
        ) : inVault ? (
          <>
            <div className="flex items-center gap-1 min-w-0">
              <Layers className="w-3.5 h-3.5 text-highlight shrink-0" />
              {ingotId ? (
                <Link to="/vault" className="hover:text-foreground truncate font-medium transition-colors">
                  Vault
                </Link>
              ) : (
                <span className="text-foreground font-medium truncate" aria-current="page">
                  Vault
                </span>
              )}
            </div>
            {ingotId && (
              <>
                <ChevronRight className="w-4 h-4 text-muted-foreground/60 shrink-0" />
                <span className="text-foreground font-medium truncate" aria-current="page">
                  {ingotTitle}
                </span>
              </>
            )}
          </>
        ) : (
          <>
        {/* Shaft segment: link back to the shaft, plus a switcher */}
        <div className="flex items-center gap-1 min-w-0 max-w-[160px] sm:max-w-xs md:max-w-sm">
          <Pickaxe className="w-3.5 h-3.5 text-highlight shrink-0" />
          {shaftId && veinId ? (
            <Link to={shaftPath} className={segmentLink}>
              {shaftTitle}
            </Link>
          ) : shaftId ? (
            <span className={currentSegment} aria-current="page">
              {shaftTitle}
            </span>
          ) : (
            <span className="text-muted-foreground truncate">Select Shaft...</span>
          )}
          <Select
            value={shaftId ?? undefined}
            onValueChange={(id) => navigate(`/shafts/${encodeURIComponent(id)}`)}
          >
            <SelectTrigger
              aria-label="Switch shaft"
              size="sm"
              className="hover:text-foreground text-muted-foreground size-5 shrink-0 justify-center border-0 bg-transparent p-0 data-[size=sm]:h-5 [&>svg]:opacity-100"
            />
            <SelectContent align="start" className="max-w-xs">
              {shafts.map((shaft) => (
                <SelectItem key={shaft.id} value={shaft.id}>
                  {shaft.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Vein segment */}
        {veinId && (
          <>
            <ChevronRight className="w-4 h-4 text-muted-foreground/60 shrink-0" />
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Folder className="w-3.5 h-3.5 text-heat shrink-0" />
              {nuggetId ? (
                <Link to={veinPath} className={segmentLink}>
                  {veinTitle}
                </Link>
              ) : (
                <span className={currentSegment} aria-current="page">
                  {veinTitle}
                </span>
              )}
              <Select
                value={veinId}
                onValueChange={(id) =>
                  navigate(`${shaftPath}/veins/${encodeURIComponent(id)}`)
                }
              >
                <SelectTrigger
                  aria-label="Switch vein"
                  size="sm"
                  className="hover:text-foreground text-muted-foreground size-5 shrink-0 justify-center border-0 bg-transparent p-0 data-[size=sm]:h-5 [&>svg]:opacity-100"
                />
                <SelectContent align="start" className="max-w-xs">
                  {veins.map((vein) => (
                    <SelectItem key={vein.id} value={vein.id}>
                      {vein.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* Nugget segment (always the current page when present) */}
        {nuggetId && (
          <>
            <ChevronRight className="w-4 h-4 text-muted-foreground/60 shrink-0" />
            <div className="flex items-center gap-1 min-w-0 truncate">
              <FileText className="w-3.5 h-3.5 text-ok shrink-0" />
              <span className={currentSegment} aria-current="page">
                {nuggetTitle}
              </span>
              <Select
                value={nuggetId}
                onValueChange={(id) =>
                  navigate(`${veinPath}/nuggets/${encodeURIComponent(id)}`)
                }
              >
                <SelectTrigger
                  aria-label="Switch nugget"
                  size="sm"
                  className="hover:text-foreground text-muted-foreground size-5 shrink-0 justify-center border-0 bg-transparent p-0 data-[size=sm]:h-5 [&>svg]:opacity-100"
                />
                <SelectContent align="start" className="max-w-xs">
                  {nuggets.map((nugget) => (
                    <SelectItem key={nugget.id} value={nugget.id}>
                      {nugget.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
          </>
        )}
      </nav>

      <div className="flex items-center gap-2 shrink-0">
        <HeaderSearch onSearch={onSearch} />
        {/* A new location key makes the page behind refetch what a restore brought back. */}
        <TrashFlyover
          onChanged={() =>
            navigate(
              { pathname: location.pathname, search: location.search, hash: location.hash },
              { replace: true },
            )
          }
        />
        <SettingsDialog />
      </div>
    </header>
  );
}
