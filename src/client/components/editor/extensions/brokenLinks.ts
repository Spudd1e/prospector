import { syntaxTree } from "@codemirror/language";
import { Facet, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { nuggetPageId } from "@/types/links";
import { parseLink } from "./linkMarkdown";

// Marks links whose Nugget is in the Trash or gone. The editor doesn't know which those are:
// whoever mounts it supplies them by id.

export type BrokenLinks = ReadonlyMap<string, "trashed" | "missing">;

const NONE: BrokenLinks = new Map();

export const brokenLinks = Facet.define<BrokenLinks, BrokenLinks>({
  combine: (values) => values[0] ?? NONE,
});

const MARKS = {
  trashed: Decoration.mark({ class: "cm-md-link-trashed", attributes: { title: "In the Trash" } }),
  missing: Decoration.mark({ class: "cm-md-link-missing", attributes: { title: "Missing Nugget" } }),
};

function build(view: EditorView): DecorationSet {
  const broken = view.state.facet(brokenLinks);
  const out: Range<Decoration>[] = [];
  if (broken.size === 0) return Decoration.none;
  const mark = (url: string, from: number, to: number) => {
    const id = nuggetPageId(url);
    const state = id && broken.get(id);
    if (state) out.push(MARKS[state].range(from, to));
  };
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        const source = () => view.state.sliceDoc(node.from, node.to);
        if (node.name === "Link") {
          const parts = parseLink(source());
          if (parts) mark(parts.url, node.from, node.to);
        } else if (
          node.name === "URL" &&
          !["Link", "Image", "LinkReference"].includes(node.node.parent?.name ?? "")
        ) {
          mark(source(), node.from, node.to);
        }
      },
    });
  }
  return Decoration.set(out, true);
}

export const brokenLinkMarks = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.startState.facet(brokenLinks) !== update.state.facet(brokenLinks) ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = build(update.view);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
  EditorView.theme({
    // The link inside keeps its own colour and underline, so they are overridden too.
    ".cm-md-link-trashed, .cm-md-link-trashed *": {
      color: "var(--muted-foreground)",
      textDecoration: "line-through",
    },
    ".cm-md-link-missing, .cm-md-link-missing *": {
      color: "var(--heat)",
      textDecoration: "underline wavy",
    },
  }),
];
