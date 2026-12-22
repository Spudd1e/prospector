import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { NuggetService } from "@/client/services/nugget.service";
import type { Nugget as NuggetNode } from "@/types";
import { MarkdownEditor } from "@/client/components/editor/MarkdownEditor";
import { MarkdownHelp } from "@/client/components/editor/MarkdownHelp";
import { CopyLinkButton } from "../components/CopyLinkButton";
import { NuggetDetailsDialog } from "../components/NuggetDetailsDialog";
import { LoadError, LoadingState } from "../components/StateMessages";
import { useBrokenLinks } from "../components/useBrokenLinks";
import { useCurrentNuggetPath } from "../components/useCurrentNuggetPath";
import { UsedInFlyover } from "../components/UsedInFlyover";
import { useDebouncedSave } from "@/client/components/editor/useDebouncedSave";
import { TagList } from "../components/TagList";

type State =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "failed" }
  | { status: "ready"; nugget: NuggetNode };

export function Nugget() {
  const { nuggetId } = useParams();
  // Keyed, so nothing read on arrival, such as "this Nugget is new", carries over to the next one.
  return <NuggetPage key={nuggetId} />;
}

function NuggetPage() {
  const { nuggetId } = useParams();
  useCurrentNuggetPath(nuggetId);
  // Set by NewNuggetButton; read once so a later location change doesn't reopen the dialog.
  const location = useLocation();
  const [newNugget] = useState(
    () => (location.state as { newNugget?: boolean } | null)?.newNugget === true,
  );
  const navigate = useNavigate();
  // History state survives a reload, so clear it once read.
  useEffect(() => {
    if (newNugget) navigate(location.pathname, { replace: true, state: null });
  }, []);
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!nuggetId) return;
      const result = await NuggetService.loadNugget(nuggetId);
      if (isCancelled()) return;
      setState(
        result.status === "ok" ? { status: "ready", nugget: result.data } : { status: result.status },
      );
    },
    [nuggetId],
  );

  // Bumped by Try again, so a retry runs through the effect and its cancellation (a slow retry for
  // one Nugget can't land after the page has moved to another).
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load, attempt]);

  if (state.status === "loading") return <LoadingState />;
  if (state.status === "not-found") {
    return <p role="alert">Nugget not found.</p>;
  }
  if (state.status === "failed") {
    return (
      <LoadError
        message="This Nugget could not be loaded."
        onRetry={() => setAttempt((a) => a + 1)}
      />
    );
  }

  const { nugget } = state;
  return (
    <article className="max-w-3xl mx-auto p-6" data-testid="nugget-content">
      <NuggetContent
        key={nugget.id}
        nugget={nugget}
        header={
          <>
            <h1 className="font-heading mb-3 text-3xl font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
              {nugget.title}
            </h1>
            <TagList tags={nugget.tags} className="mb-3" />
          </>
        }
        actions={
          <>
            <UsedInFlyover nuggetId={nugget.id} />
            <CopyLinkButton />
            <NuggetDetailsDialog
              nugget={nugget}
              openOnMount={newNugget}
              onSaved={(saved) => setState({ status: "ready", nugget: saved })}
            />
            <MarkdownHelp />
          </>
        }
      />
    </article>
  );
}

// The editor and its auto-save. Keeps the text in state so the editor stays controlled.
function NuggetContent({
  nugget,
  header,
  actions,
}: {
  nugget: NuggetNode;
  header: ReactNode;
  actions: ReactNode;
}) {
  const [content, setContent] = useState(nugget.content);
  // Counted so that a link just saved is checked too.
  const [saves, setSaves] = useState(0);
  const broken = useBrokenLinks(nugget.id, saves);
  const { status, change, flush } = useDebouncedSave(async (value) => {
    const saved = await NuggetService.updateNugget(nugget.id, { content: value });
    if (!saved) throw new Error("Saving the nugget failed");
    setSaves((n) => n + 1);
  });

  // Stable, so the editor isn't reconfigured on every keystroke and status change.
  const onChange = useCallback(
    (value: string) => {
      setContent(value);
      change(value);
    },
    [change],
  );

  return (
    <MarkdownEditor
      value={content}
      onChange={onChange}
      onBlur={flush}
      status={status}
      broken={broken}
      header={header}
      actions={actions}
    />
  );
}
