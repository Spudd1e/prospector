import { useEffect, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Chip } from "@/client/components/ui/chip";
import { Dialog, DialogContent, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";
import { appendNew, inOrderOf, smeltPath, smeltQuery, toggleItem } from "@/client/lib/smeltSearch";
import { tagsFromParams } from "@/client/lib/tagLinks";
import { useUnsavedWork } from "@/client/lib/useUnsavedWork";
import { IngotService } from "@/client/services/ingot.service";
import { NuggetService } from "@/client/services/nugget.service";
import type { NuggetLocatedSummary } from "@/types";
import { NuggetCard } from "../components/NuggetCard";
import { ReorderableList } from "../components/ReorderableList";
import { LoadError, LoadingState } from "../components/StateMessages";
import { TagPicker } from "../components/TagPicker";
import { useKnownTags } from "./useKnownTags";
import { useNuggetSearch } from "./useNuggetSearch";

// What the page that opened this one passes along: where Cancel returns to, and what to start
// selected: the Nuggets picked on a Vein, in order, or everything matching the address's tags.
export type SmeltState = { from?: string; selected?: string[]; selectAll?: boolean };

const SEARCH_DELAY_MS = 200;

const locationOf = (n: NuggetLocatedSummary) => `${n.shaftTitle} › ${n.veinTitle}`;

const sectionTitle =
  "font-heading text-muted-foreground text-xs font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]";

// Builds an Ingot from Nuggets in any Vein: pick them on the right, order and name on the left.
export function Smelt() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const state = (useLocation().state ?? {}) as SmeltState;
  // The Vein and tag filters are the URL's, so the page and its address never disagree.
  const veinId = params.get("vein");
  const tags = tagsFromParams(params);
  // Read once: an in-place refresh elsewhere in the app drops the location's state.
  const [{ from, picks, preselect }] = useState(() => {
    const picks = veinId ? (state.selected ?? []) : [];
    return {
      from: state.from ?? "/vault",
      picks,
      // The query whose results start selected, if any.
      preselect:
        state.selectAll && tags.length > 0
          ? { tags: tags.join(","), all: true }
          : picks.length > 0
            ? { veinId: veinId!, all: true }
            : null,
    };
  });
  const [text, setText] = useState("");
  const [searchText, setSearchText] = useState("");
  const [chosen, setChosen] = useState<NuggetLocatedSummary[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  // True while a whole set of matches is being fetched to select.
  const [selecting, setSelecting] = useState(preselect !== null);
  const knownTags = useKnownTags();
  const [tagQuery, setTagQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearchText(text), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  // Picks arrive as ids; their titles and locations come from the Vein's whole list.
  useEffect(() => {
    if (!preselect) return;
    let cancelled = false;
    void NuggetService.searchNuggets(preselect).then((result) => {
      if (cancelled) return;
      setSelecting(false);
      if (result.status !== "ok") {
        return setError("The Nuggets to select could not be loaded. Pick them again.");
      }
      const found = picks.length > 0 ? inOrderOf(picks, result.data.items) : result.data.items;
      setChosen((now) => appendNew(found, now));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const query = smeltQuery(veinId, searchText, tags);
  const search = useNuggetSearch(query);
  const filterTo = (vein: string | null, next: string[]) =>
    setParams(new URL(smeltPath(vein, next), window.location.origin).searchParams, {
      replace: true,
      state: { from } satisfies SmeltState,
    });

  // Everything the filters match, not only what has been loaded.
  const selectAll = async () => {
    setSelecting(true);
    setError(null);
    const result = await NuggetService.searchNuggets({ ...query, all: true });
    setSelecting(false);
    if (result.status !== "ok") return setError("The Nuggets could not all be selected.");
    setChosen((now) => appendNew(now, result.data.items));
  };
  // Remembered, so the chip keeps its name while a search shows none of the Vein's Nuggets.
  const [veinName, setVeinName] = useState<{ id: string; title: string } | null>(null);
  const found = search.items?.find((n) => n.veinId === veinId)?.veinTitle;
  if (veinId && found && (veinName?.id !== veinId || veinName.title !== found)) {
    setVeinName({ id: veinId, title: found });
  }

  // Leaving would lose these. `smelted` lets the move to the new Ingot through.
  const unsaved = chosen.length > 0 || title.trim() !== "" || description.trim() !== "";
  const smelted = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      unsaved && !smelted.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((e) => {
    if (unsaved && !smelted.current) e.preventDefault();
  });
  useUnsavedWork(() => unsaved && !smelted.current);

  const ready = title.trim() !== "" && chosen.length > 0 && !selecting;

  const smelt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const result = await IngotService.createIngot(
      title.trim(),
      chosen.map((n) => n.id),
      description.trim() || undefined,
    );
    // Left while it was saving: don't pull the person back.
    if (!mounted.current) return;
    setBusy(false);
    if (!result.ok) return setError(result.error);
    smelted.current = true;
    navigate(`/vault/${encodeURIComponent(result.ingot.id)}`);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 p-6 md:p-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
          Smelt an Ingot
        </h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(from)}>
            Cancel
          </Button>
          <Button type="submit" form="smelt-form" disabled={!ready || busy}>
            Smelt Ingot
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-heat text-sm">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-7 lg:flex-row lg:items-start">
        {/* Inert while matches are being fetched: a change made then would be undone by them. */}
        <form
          id="smelt-form"
          onSubmit={smelt}
          inert={selecting}
          className="flex min-w-0 flex-col gap-3 lg:flex-1"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className={sectionTitle}>1 · Order the Nuggets</h2>
            {chosen.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setChosen([])}>
                Clear selection
              </Button>
            )}
          </div>
          {chosen.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {selecting ? "Selecting Nuggets..." : "Pick Nuggets from the list."}
            </p>
          ) : (
            <ReorderableList
              ariaLabel="Nuggets in order"
              items={chosen}
              getId={(n) => n.id}
              getLabel={(n) => n.title}
              render={(n) => (
                <>
                  {n.title}
                  <span className="text-muted-foreground block truncate text-xs">
                    {locationOf(n)}
                  </span>
                </>
              )}
              onChange={setChosen}
              onRemove={(n) => setChosen((now) => toggleItem(now, n))}
            />
          )}
          <h2 className={sectionTitle}>2 · Name the Ingot</h2>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="smelt-title">Title</Label>
            <Input id="smelt-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="smelt-description">Description (optional)</Label>
            <Textarea
              id="smelt-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </form>

        <section
          aria-label="Nuggets to pick"
          inert={selecting}
          className="flex min-w-0 flex-col gap-3 lg:flex-[2]"
        >
          <Input
            type="search"
            aria-label="Search all Veins"
            placeholder="Search all Veins by title or content"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="smelt-tags">Filter by tags</Label>
            <TagPicker
              id="smelt-tags"
              value={tags}
              onChange={(next) => filterTo(veinId, next)}
              query={tagQuery}
              onQueryChange={setTagQuery}
              known={knownTags.known}
              creatable={false}
            />
            {knownTags.failed && (
              <LoadError message="The tags could not be loaded." onRetry={knownTags.retry} />
            )}
          </div>
          {veinId && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Chip className="gap-1">
                {veinName?.id === veinId ? veinName.title : "This Vein"}
                <button
                  type="button"
                  aria-label="Remove the Vein filter"
                  onClick={() => filterTo(null, tags)}
                >
                  <X className="size-3" />
                </button>
              </Chip>
              <span className="text-muted-foreground text-xs">
                Search and tags cover all Veins, with this Vein's matches first
              </span>
            </div>
          )}
          {search.items !== null && search.total > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              // Not while the typed search is still catching up with the list.
              disabled={selecting || text !== searchText}
              onClick={() => void selectAll()}
            >
              Select all {search.total}
            </Button>
          )}
          {search.failed ? (
            <LoadError message="The Nuggets could not be loaded." onRetry={search.retry} />
          ) : search.items === null ? (
            <LoadingState />
          ) : search.items.length === 0 ? (
            <p role="status" className="text-muted-foreground text-sm">
              {searchText.trim()
                ? `No Nuggets match “${searchText.trim()}”.`
                : tags.length > 0
                  ? "No Nuggets have all these tags."
                  : "No Nuggets yet."}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {search.items.map((nugget) => (
                <li key={nugget.id}>
                  <NuggetCard
                    nugget={nugget}
                    location={locationOf(nugget)}
                    selection={{
                      selected: chosen.some((n) => n.id === nugget.id),
                      onToggle: () => setChosen((now) => toggleItem(now, nugget)),
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          {search.moreFailed && (
            <p role="alert" className="text-heat text-sm">
              More Nuggets could not be loaded.
            </p>
          )}
          {search.hasMore && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-center"
              disabled={search.loadingMore}
              onClick={() => void search.loadMore()}
            >
              Load more
            </Button>
          )}
        </section>
      </div>

      <Dialog open={blocker.state === "blocked"} onOpenChange={(open) => !open && blocker.reset?.()}>
        <DialogContent>
          <DialogTitle>Leave without smelting?</DialogTitle>
          <p className="text-muted-foreground text-sm">
            Your selected Nuggets and anything you typed will be lost.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => blocker.reset?.()}>
              Stay
            </Button>
            <Button type="button" variant="destructive" onClick={() => blocker.proceed?.()}>
              Leave
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
