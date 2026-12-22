import { syntaxTree } from "@codemirror/language";
import { type EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";

// Auto-pairs `*` like brackets: `*` gives `*|*`, a second `*` expands it to `**|**`
// so the word can be typed inside, typing `*` at a closing `*` steps over it, and
// Backspace inside an empty pair removes both sides. A space typed right after an
// unmatched opening `*` takes the auto-added closer back (`* item`, `a * b`).
// Nothing pairs inside code.

export type StarEdit =
  | { kind: "insert"; text: string; cursor: number } // insert `text` at the cursor; cursor offset into it
  | { kind: "skip" } // move the cursor over the `*` that follows
  | null; // let CodeMirror type the character normally

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
const closesPair = (c: string | undefined) =>
  c === undefined || /[\s)\]}.,;:!?]/.test(c);

// `before` / `after`: up to two characters either side of the cursor.
export function planStar(before: string, after: string): StarEdit {
  const prev = before.at(-1);
  const next = after[0];
  if (prev === "\\") return null;
  if (prev === "*" && next === "*") {
    const beforePair = before.at(-2);
    if (beforePair === "*") return null; // deeper runs are left alone
    // After a word this is the closing run (`bold*|*`): step over it. Otherwise it is an
    // empty pair, which expands to `**|**`.
    return isWord(beforePair)
      ? { kind: "skip" }
      : { kind: "insert", text: "**", cursor: 1 };
  }
  // A `*` right after the text it closes steps over; one after a space opens something
  // new (`foo |*bar*`), so it is typed normally.
  if (next === "*" && prev !== "*") {
    return prev !== undefined && !/\s/.test(prev) ? { kind: "skip" } : null;
  }
  // A run typed against a word (`b**o**ld`, `2**3`) is plain typing: pairing it would add
  // markers the user can't see.
  if (prev === "*" && isWord(before.at(-2))) return null;
  if (isWord(prev) || !closesPair(next)) return null;
  return { kind: "insert", text: "**", cursor: 1 };
}

// A space typed in `*|*` (an auto-paired, still empty opener) is not emphasis: drop the
// closer and type the space after the lone `*`.
export function planSpace(before: string, after: string): boolean {
  return (
    before.at(-1) === "*" &&
    before.at(-2) !== "*" &&
    after[0] === "*" &&
    after[1] !== "*"
  );
}

// How many characters to delete on each side of the cursor, or 0 to do nothing special.
export function planBackspace(before: string, after: string): number {
  if (before.at(-1) !== "*" || after[0] !== "*") return 0;
  if (before.at(-2) === "*" && after[1] === "*") return 2;
  // A lone `*|*` inside a word (`2*|*3`) was typed, not paired.
  return isWord(before.at(-2)) || isWord(after[1]) ? 0 : 1;
}

const CODE = new Set(["FencedCode", "CodeBlock", "InlineCode", "CodeText"]);

function inCode(state: EditorState, pos: number): boolean {
  for (let n: ReturnType<typeof syntaxTree>["topNode"] | null = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) {
    if (CODE.has(n.name)) return true;
  }
  return false;
}

const around = (view: EditorView, pos: number) => ({
  before: view.state.sliceDoc(Math.max(0, pos - 2), pos),
  after: view.state.sliceDoc(pos, Math.min(view.state.doc.length, pos + 2)),
});

export const emphasisPairs = Prec.high([
  EditorView.inputHandler.of((view, from, to, text) => {
    const { selection } = view.state;
    if (view.composing || from !== to || selection.ranges.length !== 1) return false;
    if (text !== "*" && text !== " ") return false;
    if (inCode(view.state, from)) return false;
    const { before, after } = around(view, from);

    if (text === " ") {
      if (!planSpace(before, after)) return false;
      view.dispatch({
        changes: { from, to: from + 1, insert: " " }, // replaces the auto-added closer
        selection: { anchor: from + 1 },
        userEvent: "input.type",
      });
      return true;
    }

    const edit = planStar(before, after);
    if (!edit) return false;
    if (edit.kind === "skip") {
      view.dispatch({ selection: { anchor: from + 1 }, userEvent: "input.type" });
    } else {
      view.dispatch({
        changes: { from, insert: edit.text },
        selection: { anchor: from + edit.cursor },
        userEvent: "input.type",
      });
    }
    return true;
  }),
  keymap.of([
    {
      key: "Backspace",
      run(view) {
        const { main, ranges } = view.state.selection;
        if (ranges.length !== 1 || !main.empty || inCode(view.state, main.head)) return false;
        const { before, after } = around(view, main.head);
        const n = planBackspace(before, after);
        if (!n) return false;
        view.dispatch({
          changes: { from: main.head - n, to: main.head + n },
          userEvent: "delete.backward",
        });
        return true;
      },
    },
  ]),
]);
