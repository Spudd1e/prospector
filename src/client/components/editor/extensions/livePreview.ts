import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { type Range, Prec, type Text, findClusterBreak } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
  keymap,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { canFollow } from "./followLink";

// Live styling for headings, bold, italic, inline code, links, task lists, quotes, rules
// and fenced code. Markers are always hidden, on the cursor line too, so nothing shifts
// while editing; headingLevel.ts and the atomic ranges keep them editable. Only a fenced
// code block's fences show raw while the cursor is inside it, so the language can be
// edited. Formatting applies once the Markdown parses.

// The theme colours heading text, which would turn a line red the moment a `-` typed
// under it makes it a setext heading. Headings are styled by decorations here instead.
const plainHeadings = syntaxHighlighting(
  HighlightStyle.define(
    [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6].map(
      (tag) => ({ tag, color: "inherit", fontWeight: "inherit", textDecoration: "none" }),
    ),
  ),
);

const hidden = Decoration.replace({});
const INLINE: Record<string, { style: Decoration; marker: string }> = {
  StrongEmphasis: {
    style: Decoration.mark({ class: "cm-md-strong" }),
    marker: "EmphasisMark",
  },
  Emphasis: {
    style: Decoration.mark({ class: "cm-md-em" }),
    marker: "EmphasisMark",
  },
  InlineCode: {
    style: Decoration.mark({ class: "cm-md-code" }),
    marker: "CodeMark",
  },
};
const linkText = Decoration.mark({ class: "cm-md-link" });
const headingLine = (level: number) =>
  Decoration.line({
    class: `cm-md-h cm-md-h${level}`,
    attributes: { role: "heading", "aria-level": String(level) },
  });

const quoteLine = Decoration.line({ class: "cm-md-quote" });
const taskDoneLine = Decoration.line({ class: "cm-md-task-done" });
const codeLine = (first: boolean, last: boolean) =>
  Decoration.line({
    class: `cm-md-codeblock${first ? " cm-md-codeblock-first" : ""}${last ? " cm-md-codeblock-last" : ""}`,
  });

type Span = { from: number; to: number };

// Replaces `- [ ] ` with a checkbox. Clicking it rewrites the `[ ]` / `[x]` character,
// found from the widget's own position, so the Markdown stays the source of truth.
class CheckboxWidget extends WidgetType {
  // `offset`: distance from the start of the widget's text to the character inside `[ ]`.
  constructor(
    readonly checked: boolean,
    readonly offset: number,
  ) {
    super();
  }
  override eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.offset === this.offset;
  }
  override toDOM(view: EditorView) {
    // The gap after the box is padding on this wrapper, not margin on the box, so the
    // caret (drawn at the widget's edge) sits after the gap instead of on the box.
    const wrap = document.createElement("span");
    wrap.className = "cm-md-task";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "cm-md-checkbox themed-checkbox";
    box.checked = this.checked;
    box.setAttribute("aria-label", "Task");
    box.addEventListener("mousedown", (e) => e.preventDefault());
    box.addEventListener("click", (e) => {
      e.preventDefault();
      if (view.state.readOnly) return;
      const at = view.posAtDOM(wrap) + this.offset;
      const ch = view.state.doc.sliceString(at, at + 1);
      if (!/^[ xX]$/.test(ch)) return;
      view.dispatch({
        changes: { from: at, to: at + 1, insert: ch === " " ? "x" : " " },
        userEvent: "input.toggle",
      });
      // The click doesn't focus the editor (mousedown is cancelled), so without this
      // there'd be no caret and typing would go nowhere.
      view.focus();
    });
    wrap.append(box);
    return wrap;
  }
}

class RuleWidget extends WidgetType {
  override eq() {
    return true;
  }
  override toDOM() {
    const rule = document.createElement("span");
    rule.className = "cm-md-hr";
    return rule;
  }
}

// Stands in for a hidden code fence: the language label on the opening one, an empty
// strip on the closing one. Keeps the fence's line from collapsing.
class FenceWidget extends WidgetType {
  constructor(readonly label: string) {
    super();
  }
  override eq(other: FenceWidget) {
    return other.label === this.label;
  }
  override toDOM() {
    const fence = document.createElement("span");
    fence.className = "cm-md-fence";
    fence.textContent = this.label;
    return fence;
  }
}

// Calls `fn` for each line of `from`..`to` that falls inside the visible range `vis`.
function eachLine(
  doc: Text,
  from: number,
  to: number,
  vis: Span,
  fn: (line: { from: number; to: number; number: number }) => void,
) {
  const end = Math.min(to, vis.to);
  for (let line = doc.lineAt(Math.max(from, vis.from)); ; line = doc.line(line.number + 1)) {
    fn(line);
    if (line.to >= end || line.number === doc.lines) break;
  }
}

// For an inline link `[text](url)` spanning `from`..`to`, given its LinkMark spans in
// order: the styled text and the two hidden spans (`[` and `](url)`). Null for other
// links (reference style) and when the text is empty.
export function linkParts(from: number, to: number, marks: Span[]) {
  const [open, close, paren] = marks;
  if (marks.length !== 4 || !open || !close || !paren) return null;
  if (paren.from !== close.to || close.from <= open.to) return null;
  return {
    text: { from: open.to, to: close.from },
    hidden: [
      { from, to: open.to },
      { from: close.from, to },
    ],
  };
}

// The position reached from `pos` by stepping over chained hidden spans in `dir`
// (`pos` itself when no hidden span touches it on that side).
export function skipHidden(hidden: Span[], pos: number, dir: 1 | -1): number {
  let at = pos;
  for (let moved = true; moved; ) {
    moved = false;
    for (const h of hidden) {
      if (dir === -1 && h.to === at && h.from < at) {
        at = h.from;
        moved = true;
      } else if (dir === 1 && h.from === at && h.to > at) {
        at = h.to;
        moved = true;
      }
    }
  }
  return at;
}

// Backspace / Delete next to hidden markers acts on the visible character beyond them,
// and at a line edge joins the line, keeping the markers: it never deletes a marker the
// user can't see. A line-start marker is the exception: deleting it unwraps the heading,
// quote, task item or rule.
const UNWRAP = new Set(["QuoteMark", "ListMark", "HorizontalRule"]);
function deleteBeyondHidden(dir: 1 | -1) {
  return (view: EditorView) => {
    const { state } = view;
    const { main, ranges } = state.selection;
    if (ranges.length !== 1 || !main.empty) return false;
    const spans: Span[] = [];
    const here = state.doc.lineAt(main.head);
    view.plugin(livePreview)?.atomic.between(here.from, here.to, (from, to) => {
      spans.push({ from, to });
    });
    const pos = skipHidden(spans, main.head, dir);
    if (pos === main.head) return false;
    const line = state.doc.lineAt(pos);
    if (dir === -1 && /^\s*$/.test(state.sliceDoc(line.from, pos))) {
      const mark = syntaxTree(state).resolveInner(pos, 1).name;
      if (mark === "HeaderMark" && pos === line.from) return false;
      if (UNWRAP.has(mark)) {
        // Remove the hidden marker run ourselves: the markdown keymap's own Backspace
        // would turn a later list item into a continuation or leave a lazy quote line.
        view.dispatch({
          changes: { from: pos, to: main.head },
          selection: { anchor: pos },
          userEvent: "delete.backward",
        });
        return true;
      }
    }
    const event = dir === -1 ? "delete.backward" : "delete.forward";
    let from: number;
    let to: number;
    if (dir === -1) {
      if (pos === line.from && line.number === 1) return true;
      from =
        pos === line.from
          ? pos - 1
          : line.from + findClusterBreak(line.text, pos - line.from, false);
      to = pos;
    } else {
      if (pos === line.to && line.number === state.doc.lines) return true;
      from = pos;
      to = pos === line.to ? pos + 1 : line.from + findClusterBreak(line.text, pos - line.from, true);
    }
    view.dispatch({ changes: { from, to }, selection: { anchor: from }, userEvent: event });
    return true;
  };
}

// True when a space or tab follows position `pos` (the end of a heading's hashes).
export function hasSpaceAfter(doc: Text, pos: number): boolean {
  return /^[ \t]$/.test(doc.sliceString(pos, pos + 1));
}

function build(view: EditorView) {
  const { doc } = view.state;
  const out: Range<Decoration>[] = [];
  // Only hidden markers are atomic. Styling marks must not be, or the cursor
  // and Backspace would treat a whole bold word as a single unit.
  const hiddenRanges: Range<Decoration>[] = [];
  const hide = (from: number, to: number, widget?: WidgetType) => {
    // A cursor stranded inside a marker (half-way through typing or stepping over `**`)
    // would type into invisible text, so that marker shows raw until the cursor leaves.
    if (view.state.selection.ranges.some((r) => r.from > from && r.from < to)) return;
    const deco = widget ? Decoration.replace({ widget }) : hidden;
    out.push(deco.range(from, to));
    hiddenRanges.push(deco.range(from, to));
  };
  const inside = (node: Span) =>
    view.state.selection.ranges.some((r) => r.to >= node.from && r.from <= node.to);

  for (const vis of view.visibleRanges) {
    const { from, to } = vis;
    syntaxTree(view.state).iterate({
      from,
      to,
      enter(node) {
        const heading = /^ATXHeading([1-6])$/.exec(node.name);
        if (heading) {
          // `###` alone at the end of a line parses as an empty heading, but it only
          // becomes one for us once a space follows the hashes.
          const mark = node.node.firstChild;
          if (mark && hasSpaceAfter(doc, mark.to)) {
            out.push(
              headingLine(Number(heading[1])).range(doc.lineAt(node.from).from),
            );
          }
        } else if (
          node.name === "HeaderMark" &&
          node.node.parent?.name.startsWith("ATXHeading")
        ) {
          // Only the opening marker is hidden: hashes typed after it (to change the
          // level) parse as a closing sequence and must stay visible until the space.
          if (
            node.from === node.node.parent!.from &&
            hasSpaceAfter(doc, node.to)
          ) {
            hide(node.from, Math.min(node.to + 1, doc.lineAt(node.to).to));
          }
        } else if (node.name in INLINE) {
          const { style, marker } = INLINE[node.name]!;
          out.push(style.range(node.from, node.to));
          for (let c = node.node.firstChild; c; c = c.nextSibling) {
            if (c.name === marker) hide(c.from, c.to);
          }
        } else if (node.name === "Task") {
          // Bullet lists only: hiding an ordered list's number would lose it.
          const item = node.node.parent;
          const list = item?.parent;
          const bullet = item?.firstChild;
          const box = node.node.firstChild;
          if (
            list?.name === "BulletList" &&
            bullet?.name === "ListMark" &&
            box?.name === "TaskMarker" &&
            hasSpaceAfter(doc, box.to)
          ) {
            const checked = /^[xX]$/.test(doc.sliceString(box.from + 1, box.from + 2));
            if (checked) out.push(taskDoneLine.range(doc.lineAt(node.from).from));
            hide(bullet.from, box.to + 1, new CheckboxWidget(checked, box.from + 1 - bullet.from));
          }
        } else if (node.name === "Blockquote") {
          eachLine(doc, node.from, node.to, vis, (line) =>
            out.push(quoteLine.range(line.from)),
          );
        } else if (node.name === "QuoteMark") {
          hide(node.from, hasSpaceAfter(doc, node.to) ? node.to + 1 : node.to);
        } else if (node.name === "HorizontalRule") {
          hide(node.from, node.to, new RuleWidget());
        } else if (node.name === "FencedCode") {
          const first = doc.lineAt(node.from).number;
          const last = doc.lineAt(node.to).number;
          eachLine(doc, node.from, node.to, vis, (line) =>
            out.push(codeLine(line.number === first, line.number === last).range(line.from)),
          );
          if (!inside(node)) {
            const marks: Span[] = [];
            let info = "";
            for (let c = node.node.firstChild; c; c = c.nextSibling) {
              if (c.name === "CodeMark") marks.push({ from: c.from, to: c.to });
              else if (c.name === "CodeInfo") info = doc.sliceString(c.from, c.to).trim();
            }
            const open = marks[0];
            if (open) hide(open.from, doc.lineAt(open.from).to, new FenceWidget(info));
            const close = marks.length === 2 ? marks[1] : undefined;
            if (close) hide(close.from, close.to, new FenceWidget(""));
          }
        } else if (
          node.name === "URL" &&
          !["Link", "Image", "LinkReference"].includes(node.node.parent?.name ?? "") &&
          canFollow(doc.sliceString(node.from, node.to))
        ) {
          // A URL pasted on its own. `www.` and email addresses, which can't be followed, stay plain.
          out.push(linkText.range(node.from, node.to));
        } else if (node.name === "Link") {
          const marks: Span[] = [];
          for (let c = node.node.firstChild; c; c = c.nextSibling) {
            if (c.name === "LinkMark") marks.push({ from: c.from, to: c.to });
          }
          const parts = linkParts(node.from, node.to, marks);
          // Raw while the cursor is inside: a hidden URL could not be typed or edited.
          const editing = view.state.selection.ranges.some(
            (r) => r.to > node.from && r.from < node.to,
          );
          if (parts && !editing) {
            out.push(linkText.range(parts.text.from, parts.text.to));
            for (const h of parts.hidden) hide(h.from, h.to);
          }
        }
      },
    });
  }
  return {
    decorations: Decoration.set(out, true),
    atomic: Decoration.set(hiddenRanges, true),
  };
}

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    atomic: DecorationSet;
    constructor(view: EditorView) {
      ({ decorations: this.decorations, atomic: this.atomic } = build(view));
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        ({ decorations: this.decorations, atomic: this.atomic } = build(
          update.view,
        ));
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
    provide: (plugin) => [
      EditorView.atomicRanges.of(
        (view) => view.plugin(plugin)?.atomic ?? Decoration.none,
      ),
      Prec.highest(plainHeadings),
      Prec.highest(
        keymap.of([
          { key: "Backspace", run: deleteBeyondHidden(-1) },
          { key: "Delete", run: deleteBeyondHidden(1) },
        ]),
      ),
    ],
  },
);
