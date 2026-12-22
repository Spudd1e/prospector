import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { MarkdownEditor } from "@/client/components/editor/MarkdownEditor";
import { Button } from "@/client/components/ui/button";
import { keepLastGood, type LoadResult } from "@/client/services/loadResult";
import { IngotService } from "@/client/services/ingot.service";
import type { Ingot, IngotSource } from "@/types";
import { ResmeltEditor } from "../components/ResmeltEditor";
import { LoadError, LoadingState } from "../components/StateMessages";
import { TagList } from "../components/TagList";
import { useBrokenLinks } from "../components/useBrokenLinks";

const enc = encodeURIComponent;
const nuggetPath = (s: IngotSource) =>
  `/shafts/${enc(s.shaftId!)}/veins/${enc(s.veinId!)}/nuggets/${enc(s.nuggetId)}`;

// One Ingot: its sources' current content, one after another in order. Read only: the text is
// edited on each Nugget's own page.
export function IngotPage() {
  const { ingotId } = useParams();
  const location = useLocation();
  const [result, setResult] = useState<{ id: string; result: LoadResult<Ingot> } | null>(null);
  // Bumped by Try again so a retry runs through the effect below.
  const [attempt, setAttempt] = useState(0);
  // Resmelt mode edits the order and the sources; the rest of the page stays read only.
  const [resmelting, setResmelting] = useState(false);

  const load = useCallback(
    async (isCancelled: () => boolean) => {
      if (!ingotId) return;
      const next = await IngotService.loadIngot(ingotId);
      if (isCancelled()) return;
      // A refresh that fails keeps the Ingot already on screen.
      setResult((prev) => ({
        id: ingotId,
        result: keepLastGood(prev?.id === ingotId ? prev.result : null, next),
      }));
    },
    [ingotId],
  );
  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load, location.key, attempt]);

  const current = result && result.id === ingotId ? result.result : null;
  if (current === null) return <LoadingState />;
  if (current.status === "not-found") {
    return (
      <p role="alert" className="text-muted-foreground p-10 text-sm">
        Ingot not found.
      </p>
    );
  }
  if (current.status === "failed") {
    return (
      <LoadError
        message="This Ingot could not be loaded."
        onRetry={() => {
          setResult(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  }

  const ingot = current.data;
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 p-6" data-testid="ingot-content">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
            {ingot.title}
          </h1>
          {!resmelting && (
            <Button type="button" variant="outline" size="sm" onClick={() => setResmelting(true)}>
              Resmelt
            </Button>
          )}
        </div>
        {ingot.description && <p className="text-muted-foreground text-sm">{ingot.description}</p>}
        {/* While resmelting, a chip would lead away from the draft. */}
        <TagList tags={ingot.tags} linkTo={resmelting ? null : undefined} />
      </header>
      {resmelting ? (
        <ResmeltEditor
          ingot={ingot}
          onCancel={() => setResmelting(false)}
          onSaved={(saved) => {
            setResult({ id: saved.id, result: { status: "ok", data: saved } });
            setResmelting(false);
          }}
        />
      ) : (
        <>
          {ingot.sources.length === 0 && (
            <p className="text-muted-foreground text-sm">This Ingot has no sources.</p>
          )}
          {ingot.sources.map((source) => (
            <SourceSection key={source.nuggetId} source={source} />
          ))}
        </>
      )}
    </article>
  );
}

// One source: the Nugget's title with a link to it, and its content rendered read only. A Nugget
// that is in the Trash or gone for good leaves a placeholder instead.
function SourceSection({ source }: { source: IngotSource }) {
  if (source.state !== "live") {
    return (
      <section className="bg-sunk text-muted-foreground rounded-lg border border-dashed px-6 py-4 text-sm">
        {source.state === "trashed"
          ? "Nugget deleted. Its content returns here if the Nugget is restored from the Trash."
          : "Nugget missing. It was deleted for good; resmelt this Ingot to remove it."}
      </section>
    );
  }
  return (
    <section
      aria-label={source.title}
      className="bg-card rounded-lg border px-6 py-5 shadow-plate sm:px-9"
    >
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
          {source.title}
        </h2>
        <Link to={nuggetPath(source)} className="text-highlight shrink-0 text-xs hover:underline">
          Open source
        </Link>
      </div>
      <SourceText source={source} />
    </section>
  );
}

function SourceText({ source }: { source: IngotSource }) {
  const broken = useBrokenLinks(source.nuggetId);
  return <MarkdownEditor value={source.content ?? ""} broken={broken} readOnly inline />;
}
