import { useState, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/client/components/ui/button";
import { Label } from "@/client/components/ui/label";
import { smeltPath } from "@/client/lib/smeltSearch";
import { addTagPath, tagPath, tagsFromParams } from "@/client/lib/tagLinks";
import { IngotService } from "@/client/services/ingot.service";
import { NuggetService } from "@/client/services/nugget.service";
import type { IngotSummary, NuggetLocatedSummary } from "@/types";
import { IngotCard } from "../components/IngotCard";
import { NuggetCard } from "../components/NuggetCard";
import { LoadError, LoadingState } from "../components/StateMessages";
import { TagPicker } from "../components/TagPicker";
import type { SmeltState } from "./Smelt";
import { useKnownTags } from "./useKnownTags";
import { usePagedList } from "./usePagedList";

const enc = encodeURIComponent;
const nuggetPath = (n: NuggetLocatedSummary) =>
  `/shafts/${enc(n.shaftId)}/veins/${enc(n.veinId)}/nuggets/${enc(n.id)}`;

// Nuggets and Ingots across every Vein that have all the chosen tags. The choice lives in the
// address, so reload and Back keep it.
export function Tags() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const tags = tagsFromParams(params);
  const [query, setQuery] = useState("");
  const knownTags = useKnownTags(location.key);

  const choose = (next: string[]) =>
    setParams(new URL(tagPath(next), window.location.origin).searchParams, { replace: true });

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-6 md:p-10">
      <h1 className="font-heading text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
        Tags
      </h1>
      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor="tag-filter">Filter by tags (all must match)</Label>
        <TagPicker
          id="tag-filter"
          value={tags}
          onChange={choose}
          query={query}
          onQueryChange={setQuery}
          known={knownTags.known}
          creatable={false}
        />
      </div>
      {knownTags.failed && (
        <LoadError message="The tags could not be loaded." onRetry={knownTags.retry} />
      )}
      {tags.length === 0 ? (
        <p className="text-muted-foreground text-sm">Pick a tag to see its Nuggets.</p>
      ) : (
        <TagResults key={tags.join(",")} tags={tags} />
      )}
    </div>
  );
}

function TagResults({ tags }: { tags: string[] }) {
  const wanted = tags.join(",");
  const ingots = usePagedList<IngotSummary>(wanted, (cursor) =>
    IngotService.searchIngots({ tags: wanted, ...(cursor && { cursor }) }),
  );
  const nuggets = usePagedList<NuggetLocatedSummary>(wanted, (cursor) =>
    NuggetService.searchNuggets({ tags: wanted, ...(cursor && { cursor }) }),
  );
  const tagLink = (tag: string) => addTagPath(tags, tag);
  const navigate = useNavigate();
  // Every matching Nugget starts selected; Ingots can't be sources of another Ingot.
  const smeltThese = () => {
    const state: SmeltState = { from: tagPath(tags), selectAll: true };
    navigate(smeltPath(null, tags), { state });
  };

  if (ingots.items?.length === 0 && nuggets.items?.length === 0) {
    return (
      <p role="status" className="text-muted-foreground text-sm">
        Nothing has all these tags.
      </p>
    );
  }
  return (
    <>
      <Section name="Ingot" list={ingots}>
        {(ingot) => <IngotCard ingot={ingot} badge tagLink={tagLink} />}
      </Section>
      <Section
        name="Nugget"
        list={nuggets}
        action={
          <Button type="button" onClick={smeltThese}>
            Smelt these
          </Button>
        }
      >
        {(nugget) => (
          <NuggetCard
            nugget={nugget}
            to={nuggetPath(nugget)}
            location={`${nugget.shaftTitle} › ${nugget.veinTitle}`}
            tagLink={tagLink}
          />
        )}
      </Section>
    </>
  );
}

// One kind of result, with its own count and Load more. Hidden when it has none.
function Section<T extends { id: string }>({
  name,
  list,
  action,
  children,
}: {
  // Shown beside the count.
  action?: ReactNode;
  name: "Ingot" | "Nugget";
  list: ReturnType<typeof usePagedList<T>>;
  children: (item: T) => ReactNode;
}) {
  if (list.failed) {
    return <LoadError message={`The ${name}s could not be loaded.`} onRetry={list.retry} />;
  }
  if (list.items === null) return <LoadingState />;
  if (list.items.length === 0) return null;
  return (
    <section aria-label={`${name}s`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-muted-foreground text-sm">
          {list.total} matching {list.total === 1 ? name : `${name}s`}
        </p>
        {action}
      </div>
      <ul className="flex flex-col gap-3">
        {list.items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
      {list.moreFailed && (
        <p role="alert" className="text-heat text-sm">
          More {name}s could not be loaded.
        </p>
      )}
      {list.hasMore && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-center"
          disabled={list.loadingMore}
          onClick={() => void list.loadMore()}
        >
          Load more {name}s
        </Button>
      )}
    </section>
  );
}
