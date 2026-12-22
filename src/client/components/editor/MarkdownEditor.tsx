import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CodeMirror from "@uiw/react-codemirror";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import type { SaveStatus } from "./autosaver";
import { brokenLinkMarks, brokenLinks, type BrokenLinks } from "./extensions/brokenLinks";
import { emphasisPairs } from "./extensions/emphasisPairs";
import { formatReporter } from "./extensions/formatAtCursor";
import { headingLevel } from "./extensions/headingLevel";
import { scrollToHeading } from "./extensions/headings";
import { nuggetCompletion } from "./extensions/linkCompletion";
import { openAppPage } from "./extensions/followLink";
import { linkPopover } from "./extensions/linkPopover";
import { livePreview } from "./extensions/livePreview";
import { proseTheme, tokenColours } from "./proseTheme";
import { Chip } from "@/client/components/ui/chip";
import { NuggetService } from "@/client/services/nugget.service";
import { SearchService } from "@/client/services/search.service";
import { cn } from "@/client/lib/utils";
import { nuggetPageId } from "@/types/links";

export type MarkdownEditorProps = {
  value: string;
  onChange?: (markdown: string) => void;
  onBlur?: () => void;
  // Shown in the corner; the editor itself doesn't save anything.
  status?: SaveStatus;
  // Rendered at the top of the document plate, above the text (the page's title and tags).
  header?: ReactNode;
  // Extra controls at the end of the toolbar.
  actions?: ReactNode;
  // Appended after the built-in extensions; this is how addons plug in.
  extensions?: Extension[];
  readOnly?: boolean;
  // Just the rendered text: no toolbar and no document plate. For showing
  // content inside another page (an Ingot's sources); pair it with `readOnly`.
  inline?: boolean;
  // Nugget links to mark as trashed or missing, by Nugget id.
  broken?: BrokenLinks;
};

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: "",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Save failed",
};

const NO_EXTENSIONS: Extension[] = [];

// Whether a link names the heading of the Nugget already open, however its path is written: a link
// from before a move has the old Shaft and Vein.
const isOpenHeading = (path: string, pathname: string, hash: string) => {
  const url = new URL(path, "http://app");
  const id = nuggetPageId(url.pathname);
  return url.hash !== "" && url.hash === new URL(hash, url).hash && id === nuggetPageId(pathname);
};

const nuggetSuggestions = nuggetCompletion(
  async (query) => {
    const found = await SearchService.nuggetTitles(query);
    return found.status === "ok" ? found.data.items : [];
  },
  async (id) => {
    const found = await NuggetService.loadNugget(id);
    return found.status === "ok" ? found.data : null;
  },
);

export function MarkdownEditor({
  value,
  onChange,
  onBlur,
  status = "idle",
  header,
  actions,
  extensions = NO_EXTENSIONS,
  readOnly = false,
  inline = false,
  broken,
}: MarkdownEditorProps) {
  const [formats, setFormats] = useState<string[]>([]);
  const reporter = useMemo(() => formatReporter(setFormats), []);
  const navigate = useNavigate();
  const location = useLocation();
  const here = useRef(location);
  here.current = location;

  // The page's own editor goes to the heading its address names. An inline one is a part of
  // another page, so the address isn't about it.
  const [view, setView] = useState<EditorView | null>(null);
  useEffect(() => {
    if (view && !inline && location.hash) scrollToHeading(view, location.hash.slice(1));
  }, [view, inline, location.hash]);

  const all = useMemo<Extension[]>(
    () => [
      markdown({ base: markdownLanguage, codeLanguages: languages }),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": "Markdown editor" }),
      EditorView.domEventHandlers({ blur: () => void onBlur?.() }),
      proseTheme,
      tokenColours,
      emphasisPairs,
      reporter,
      openAppPage.of((path, from) => {
        const { pathname, hash } = here.current;
        // The address already names this heading, so nothing would change: scroll here.
        if (isOpenHeading(path, pathname, hash)) {
          scrollToHeading(from, hash.slice(1));
        } else void navigate(path);
      }),
      nuggetSuggestions,
      headingLevel,
      livePreview,
      linkPopover,
      brokenLinkMarks,
      ...(broken ? [brokenLinks.of(broken)] : []),
      ...extensions,
    ],
    [onBlur, extensions, reporter, navigate, broken],
  );

  const codeMirror = (
    <CodeMirror
      value={value}
      onChange={onChange}
      onCreateEditor={setView}
      readOnly={readOnly}
      editable={!(inline && readOnly)}
      theme="none"
      basicSetup={{
        lineNumbers: false,
        foldGutter: false,
        highlightActiveLine: false,
        highlightActiveLineGutter: false,
      }}
      extensions={all}
    />
  );
  if (inline) return codeMirror;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-xs">
        <span
          role="status"
          aria-live="polite"
          className={cn("text-muted-foreground", status === "error" && "text-heat")}
        >
          {STATUS_TEXT[status]}
        </span>
        <div className="flex items-center gap-2.5">
          {formats.length > 0 && (
            <Chip tone="accent" role="group" aria-label="Formatting at cursor">
              {formats.join(" · ")}
            </Chip>
          )}
          {actions}
        </div>
      </div>
      <div
        data-slot="document-plate"
        className="bg-card rounded-lg border px-6 py-6 shadow-plate sm:px-11 sm:py-9"
      >
        {header}
        {codeMirror}
      </div>
    </div>
  );
}
