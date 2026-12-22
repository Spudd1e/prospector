import { syntaxTree } from "@codemirror/language";
import { StateEffect, StateField } from "@codemirror/state";
import { EditorView, type Tooltip, showTooltip } from "@codemirror/view";
import { canFollow, followLink } from "./followLink";
import { formatLink, parseLink } from "./linkMarkdown";

// Clicking a rendered link (live preview) opens a small popover with the link's text and
// URL; a bare URL has no text, and gains the `[text](url)` form when given some. Edits rewrite
// the Markdown in place, so the document stays the
// source of truth. The click doesn't move the cursor, so the link stays rendered.
// Ctrl+click or ⌘+click follows the link instead, as does any click when read only.

// `bare`: the range started as a URL on its own.
type LinkRange = { from: number; to: number; bare: boolean };
type Open = LinkRange & { create: Tooltip["create"] };

const openLink = StateEffect.define<LinkRange>();
const setRange = StateEffect.define<{ from: number; to: number }>();
const closeLink = StateEffect.define<null>();

function createPopover(view: EditorView, getRange: () => LinkRange | null) {
  // The parts of the link in the range as it is now.
  const read = ({ from, to, bare }: LinkRange) => {
    const source = view.state.sliceDoc(from, to);
    return parseLink(source) ?? (bare ? { text: "", url: source.replace(/^<|>$/g, ""), title: null } : null);
  };

  const dom = document.createElement("div");
  dom.className = "cm-link-popover";
  dom.setAttribute("role", "dialog");
  dom.setAttribute("aria-label", "Edit link");

  const field = (label: string) => {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("aria-label", label);
    wrap.append(input);
    dom.append(wrap);
    return input;
  };
  const textInput = field("Link text");
  const urlInput = field("Link URL");
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Open link";
  dom.append(open);

  const range = getRange();
  const parts = range ? read(range) : null;
  textInput.value = parts?.text ?? "";
  urlInput.value = parts?.url ?? "";
  const refreshOpen = () => {
    open.disabled = !canFollow(urlInput.value);
  };
  refreshOpen();

  // Rewrites the link from the fields on every keystroke.
  const apply = () => {
    refreshOpen();
    const r = getRange();
    const cur = r && read(r);
    if (!r || !cur) return;
    // A bare URL stays one, in its `<>` if it has them, until it is given a text.
    const angled = view.state.sliceDoc(r.from, r.from + 1) === "<";
    const next =
      r.bare && !textInput.value
        ? angled
          ? `<${urlInput.value}>`
          : urlInput.value
        : formatLink({ ...cur, text: textInput.value, url: urlInput.value });
    view.dispatch({
      changes: { from: r.from, to: r.to, insert: next },
      effects: setRange.of({ from: r.from, to: r.from + next.length }),
      userEvent: "input.type.link",
    });
  };
  textInput.addEventListener("input", apply);
  urlInput.addEventListener("input", apply);
  open.addEventListener("click", () => {
    const url = urlInput.value;
    if (!canFollow(url)) return;
    // Closed first, as following may replace the page and the editor with it.
    view.dispatch({ effects: closeLink.of(null) });
    followLink(view, url);
  });
  // Moving focus out of the popover (to the page or the editor) closes it.
  dom.addEventListener("focusout", (e) => {
    // Removing the popover also fires focusout; by then the field is already null.
    if (!view.state.field(linkField, false)) return;
    if (!dom.contains(e.relatedTarget as Node | null)) view.dispatch({ effects: closeLink.of(null) });
  });
  dom.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || (e.key === "Enter" && e.target !== open)) {
      e.preventDefault();
      view.dispatch({ effects: closeLink.of(null) });
      view.focus();
    }
  });
  return { dom, mount: () => textInput.focus() };
}

const linkField = StateField.define<Open | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(closeLink)) return null;
      if (e.is(openLink)) {
        const range = { ...e.value };
        // Any document change not made by the popover closes it (below), so the range stays valid.
        const create: Tooltip["create"] = (view) =>
          createPopover(view, () => {
            const f = view.state.field(linkField, false);
            return f ? { from: f.from, to: f.to, bare: f.bare } : null;
          });
        return { ...range, create };
      }
      if (e.is(setRange) && value) return { ...value, ...e.value };
    }
    if (value && tr.docChanged && !tr.effects.some((e) => e.is(setRange))) return null;
    return value;
  },
  provide: (f) =>
    showTooltip.compute([f], (state): Tooltip | null => {
      const v = state.field(f);
      return v ? { pos: v.from, above: false, create: v.create } : null;
    }),
});

// The `[text](url)` Link or the bare URL containing `pos`: its range and its address.
function linkAt(view: EditorView, pos: number, side: -1 | 1) {
  let bare: { from: number; to: number; url: string; bare: true } | null = null;
  for (let n = syntaxTree(view.state).resolveInner(pos, side); n; n = n.parent!) {
    if (n.name === "URL") {
      bare = { from: n.from, to: n.to, url: view.state.sliceDoc(n.from, n.to), bare: true };
    }
    // `<url>`: the brackets are replaced along with it.
    if (n.name === "Autolink" && bare) bare = { ...bare, from: n.from, to: n.to };
    if (n.name === "Link") {
      const parts = parseLink(view.state.sliceDoc(n.from, n.to));
      return parts && { from: n.from, to: n.to, url: parts.url, bare: false };
    }
    if (!n.parent) break;
  }
  return bare;
}

export const linkPopover = [
  linkField,
  EditorView.domEventHandlers({
    mousedown(event, view) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".cm-md-link") || event.button !== 0) return false;
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      // A click on the last character can land just past the link, so look back too.
      const link = pos === null ? null : (linkAt(view, pos, 1) ?? linkAt(view, pos, -1));
      if (!link) return false;
      const follow = event.ctrlKey || event.metaKey || view.state.readOnly;
      event.preventDefault();
      // Close an open popover first: replacing it removes the focused one mid-update, and its
      // focusout handler may only dispatch once the field is null.
      if (view.state.field(linkField)) view.dispatch({ effects: closeLink.of(null) });
      if (follow) followLink(view, link.url);
      else view.dispatch({ effects: openLink.of({ from: link.from, to: link.to, bare: link.bare }) });
      return true;
    },
    // Clicking elsewhere in the editor closes it.
    focus: (_e, view) => {
      if (view.state.field(linkField)) view.dispatch({ effects: closeLink.of(null) });
    },
  }),
  // Mirrors the shared Input and outline Button (ui/input.tsx, ui/button.tsx) with the same tokens.
  EditorView.theme({
    ".cm-tooltip.cm-link-popover": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      padding: "12px",
      width: "280px",
      background: "var(--popover)",
      color: "var(--popover-foreground)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius-md)",
      boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
      fontSize: "14px",
    },
    ".cm-link-popover label": {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      fontSize: "14px",
      fontWeight: "500",
      lineHeight: "1",
    },
    ".cm-link-popover input": {
      boxSizing: "border-box",
      width: "100%",
      height: "36px",
      background: "var(--sunk)",
      color: "var(--foreground)",
      border: "1px solid var(--input)",
      borderRadius: "var(--radius-md)",
      padding: "4px 12px",
      fontSize: "14px",
      fontWeight: "400",
      outline: "none",
      transition: "color 150ms, box-shadow 150ms",
    },
    ".cm-link-popover input:focus-visible": {
      borderColor: "var(--ring)",
      boxShadow: "0 0 0 3px color-mix(in srgb, var(--ring) 50%, transparent)",
    },
    ".cm-link-popover button": {
      alignSelf: "flex-start",
      height: "34px",
      padding: "0 12px",
      background: "var(--sunk)",
      color: "var(--foreground)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius-md)",
      fontSize: "14px",
      fontWeight: "500",
      cursor: "pointer",
      outline: "none",
      transition: "all 150ms",
    },
    ".cm-link-popover button:hover:not(:disabled)": {
      background: "var(--accent)",
      color: "var(--accent-foreground)",
    },
    ".cm-link-popover button:focus-visible": {
      borderColor: "var(--ring)",
      boxShadow: "0 0 0 3px color-mix(in srgb, var(--ring) 50%, transparent)",
    },
    ".cm-link-popover button:disabled": { opacity: "0.5", pointerEvents: "none" },
  }),
];
