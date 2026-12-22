import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Chip } from "@/client/components/ui/chip";
import { Dialog, DialogContent, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { highlightParts } from "@/client/lib/searchHighlight";
import {
  isMac,
  isQuickJumpKey,
  moveSelection,
  resultLocation,
  resultPath,
} from "@/client/lib/quickJump";
import { cn } from "@/client/lib/utils";
import { SearchService } from "@/client/services/search.service";
import type { SearchResult } from "@/types";

const DEBOUNCE_MS = 120;
const KIND_LABELS = { shaft: "Shaft", vein: "Vein", nugget: "Nugget", ingot: "Ingot" } as const;

export type QuickJumpHandle = {
  // Opens the modal with `query` already typed.
  open: (query: string) => void;
};

// ⌘K / Ctrl+K from anywhere opens a search over everything, driven by the keyboard. The header's
// search box opens it too, through `ref`.
export function QuickJump({ ref }: { ref?: Ref<QuickJumpHandle> }) {
  // The query it opened with, or null while closed.
  const [opened, setOpened] = useState<string | null>(null);
  // Where focus was, to put it back when the modal is dismissed without going anywhere.
  const opener = useRef<HTMLElement | null>(null);
  // Set while that happens, so an opener that opens on focus doesn't open it again.
  const restoring = useRef(false);

  const open = useCallback((query: string) => {
    // Not over another dialog: jumping away could drop what was being typed there.
    if (restoring.current || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
    opener.current = document.activeElement as HTMLElement | null;
    setOpened(query);
  }, []);
  useImperativeHandle(ref, () => ({ open }), [open]);

  useEffect(() => {
    const mac = isMac(navigator.platform);
    const onKey = (e: KeyboardEvent) => {
      if (!isQuickJumpKey(e, mac)) return;
      // Before the editor or the browser can use the shortcut.
      e.preventDefault();
      e.stopPropagation();
      open("");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <Dialog open={opened !== null} onOpenChange={(next) => !next && setOpened(null)}>
      <DialogContent
        className="top-[12%] translate-y-0 gap-0 p-0 sm:max-w-xl"
        // The cursor goes after any text already there: Radix would select it, and the next
        // character typed would replace it.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const input = (e.currentTarget as HTMLElement).querySelector("input");
          input?.focus();
          input?.setSelectionRange(input.value.length, input.value.length);
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          restoring.current = true;
          if (opener.current?.isConnected) opener.current.focus();
          restoring.current = false;
        }}
      >
        <DialogTitle className="sr-only">Quick jump</DialogTitle>
        {/* Mounted only while open, so every opening starts afresh with the query it was given. */}
        <QuickJumpSearch
          initialQuery={opened ?? ""}
          onJump={() => {
            opener.current = null;
            setOpened(null);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// The answer to one query; `items` is null when the search failed.
type Answer = { query: string; items: SearchResult[] | null };

function QuickJumpSearch({ initialQuery, onJump }: { initialQuery: string; onJump: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [selected, setSelected] = useState(0);
  const current = useRef<HTMLLIElement>(null);
  const typed = query.trim();

  // The previous answer stays on screen until the next one arrives. One that arrives after the
  // query has moved on is dropped, however slow it was.
  useEffect(() => {
    if (!typed) return setAnswer(null);
    let latest = true;
    const timer = setTimeout(async () => {
      const result = await SearchService.search(typed);
      if (!latest) return;
      setAnswer({ query: typed, items: result.status === "ok" ? result.data.items : null });
      setSelected(0);
    }, DEBOUNCE_MS);
    return () => {
      latest = false;
      clearTimeout(timer);
    };
  }, [typed]);

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [selected, answer]);

  const shown = typed ? answer : null;
  const items = shown?.items ?? [];

  const jump = (result: SearchResult) => {
    onJump();
    navigate(resultPath(result));
  };

  const keyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setSelected(moveSelection(selected, e.key === "ArrowDown" ? 1 : -1, items.length));
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Not while the results are still an earlier query's: they aren't what is being typed for.
      const result = items[selected];
      if (result && shown?.query === typed) jump(result);
    }
  };

  const message = !typed
    ? "Type to search Shafts, Veins, Nuggets and Ingots"
    : shown?.items === null
      ? "Search failed. Try again"
      : shown && items.length === 0
        ? `No matches for “${shown.query}”`
        : null;

  return (
    <>
      <div className="flex items-center gap-2 border-b px-3 py-2 pr-12">
        <Search aria-hidden className="text-muted-foreground size-4 shrink-0" />
        <Input
          role="combobox"
          aria-label="Search"
          aria-expanded={items.length > 0}
          aria-controls="quick-jump-results"
          aria-activedescendant={items[selected] ? `quick-jump-${items[selected].id}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder="Search…"
          className="border-0 focus-visible:ring-0"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={keyDown}
        />
      </div>
      {/* Always there, so screen readers hear what appears in it. */}
      <p
        role="status"
        className={cn("text-muted-foreground text-center text-sm", message && "px-4 py-6")}
      >
        {message}
      </p>
      <ul
        id="quick-jump-results"
        role="listbox"
        aria-label="Search results"
        // Keeps focus in the input while the mouse is used.
        onMouseDown={(e) => e.preventDefault()}
        className={cn("max-h-[60vh] overflow-y-auto", items.length > 0 && "p-1")}
      >
        {items.map((result, i) => (
          <li
            key={result.id}
            id={`quick-jump-${result.id}`}
            ref={i === selected ? current : undefined}
            role="option"
            aria-selected={i === selected}
            onMouseMove={() => setSelected(i)}
            onClick={() => jump(result)}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-md px-3 py-2",
              i === selected && "bg-accent text-accent-foreground",
            )}
          >
            <Chip className="mt-0.5 w-16 justify-center">{KIND_LABELS[result.kind]}</Chip>
            <div className="min-w-0 flex-1 text-sm">
              <div className="truncate">
                <Highlighted text={result.title} query={shown!.query} />
              </div>
              <div className="text-muted-foreground truncate text-xs">{resultLocation(result)}</div>
              {result.snippet && (
                <div className="text-muted-foreground line-clamp-2 text-xs">
                  <Highlighted text={result.snippet} query={shown!.query} />
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="text-muted-foreground flex justify-between gap-2 border-t px-4 py-2 text-xs">
        <span>↑↓ navigate · ↵ open · esc close</span>
        {items.length > 0 && (
          <span>
            {items.length} result{items.length > 1 ? "s" : ""}
          </span>
        )}
      </div>
    </>
  );
}

const Highlighted = ({ text, query }: { text: string; query: string }) =>
  highlightParts(text, query).map((part, i) =>
    part.match ? (
      <strong key={i} className="text-highlight font-semibold">
        {part.text}
      </strong>
    ) : (
      part.text
    ),
  );
