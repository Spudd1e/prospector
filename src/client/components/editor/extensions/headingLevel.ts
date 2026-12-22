import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Line, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { hasSpaceAfter } from "./livePreview";

// Heading markers are hidden, so the level is changed by typing `###` then a space in
// front of the heading text, like Confluence: the typed hashes replace the old marker.
// Backspace at the start of the text removes the (atomic) marker, making a paragraph.

export type HeadingTyping =
  | { kind: "insert"; at: number } // insert the typed character at this line offset instead
  | { kind: "replace-level"; level: number } // replace marker + typed hashes with this level
  | null; // default typing

// `line`: the heading line's text. `markerEnd`: line offset just after the hidden marker and
// its space. `offset`: cursor offset in the line.
export function planHeadingTyping(
  line: string,
  markerEnd: number,
  offset: number,
  typed: string,
): HeadingTyping {
  // Typing at the very start would land before the hidden marker and break the heading.
  if (offset < markerEnd) return { kind: "insert", at: markerEnd };
  if (typed === " ") {
    const hashes = line.slice(markerEnd, offset);
    if (/^#{1,6}$/.test(hashes)) return { kind: "replace-level", level: hashes.length };
  }
  return null;
}

// Line offset just after a formatted heading's marker and its space, or null when the
// line isn't a formatted heading.
function headingMarkerEnd(state: EditorState, line: Line): number | null {
  const mark = syntaxTree(state).resolveInner(line.from, 1);
  if (
    mark.name !== "HeaderMark" ||
    mark.from !== line.from ||
    !mark.parent?.name.startsWith("ATXHeading") ||
    !hasSpaceAfter(state.doc, mark.to)
  ) {
    return null;
  }
  return Math.min(mark.to + 1, line.to) - line.from;
}

// Joining a heading line onto the line above carries only its text: the hidden marker is
// dropped with the line break, so `Intro` + `## Title` becomes `IntroTitle`, not `Intro## Title`.
function joinStrippingMarker(view: EditorView, direction: "backward" | "forward") {
  const { state } = view;
  const { main, ranges } = state.selection;
  if (ranges.length !== 1 || !main.empty) return false;
  const line = state.doc.lineAt(main.head);
  if (direction === "backward") {
    if (main.head !== line.from || line.number === 1) return false;
    const markerEnd = headingMarkerEnd(state, line);
    if (markerEnd === null) return false;
    const prev = state.doc.line(line.number - 1);
    view.dispatch({
      changes: { from: prev.to, to: line.from + markerEnd },
      selection: { anchor: prev.to },
      userEvent: "delete.backward",
    });
    return true;
  }
  if (main.head !== line.to || line.number === state.doc.lines) return false;
  const next = state.doc.line(line.number + 1);
  const markerEnd = headingMarkerEnd(state, next);
  if (markerEnd === null) return false;
  view.dispatch({
    changes: { from: line.to, to: next.from + markerEnd },
    selection: { anchor: line.to },
    userEvent: "delete.forward",
  });
  return true;
}

export const headingLevel = Prec.high([
  keymap.of([
    { key: "Backspace", run: (view) => joinStrippingMarker(view, "backward") },
    { key: "Delete", run: (view) => joinStrippingMarker(view, "forward") },
  ]),
  EditorView.inputHandler.of((view, from, to, text) => {
    const { state } = view;
    if (
      view.composing ||
      from !== to ||
      state.selection.ranges.length !== 1 ||
      text.length !== 1
    ) {
      return false;
    }
    const line = state.doc.lineAt(from);
    const markerEnd = headingMarkerEnd(state, line);
    if (markerEnd === null) return false;
    const plan = planHeadingTyping(line.text, markerEnd, from - line.from, text);
    if (!plan) return false;
    if (plan.kind === "insert") {
      const at = line.from + plan.at;
      view.dispatch({
        changes: { from: at, insert: text },
        selection: { anchor: at + text.length },
        userEvent: "input.type",
      });
    } else {
      const insert = "#".repeat(plan.level) + " ";
      view.dispatch({
        changes: { from: line.from, to: from, insert },
        selection: { anchor: line.from + insert.length },
        userEvent: "input.type",
      });
    }
    return true;
  }),
]);
