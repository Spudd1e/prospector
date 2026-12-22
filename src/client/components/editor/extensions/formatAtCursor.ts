import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { SyntaxNode, Tree } from "@lezer/common";

const HEADING = /^(?:ATX|Setext)Heading([1-6])$/;

const INLINE: Record<string, string> = {
  StrongEmphasis: "Bold",
  Emphasis: "Italic",
  InlineCode: "Code",
  Link: "Link",
};

// The formatting that applies at `pos`, innermost first, e.g. ["Bold", "Heading 2"].
// A node ending exactly at `pos` counts: the cursor steps over hidden closing markers.
export function formatAt(tree: Tree, pos: number): string[] {
  const out: string[] = [];
  let node: SyntaxNode | null = tree.resolveInner(pos, -1);
  for (; node; node = node.parent) {
    const heading = HEADING.exec(node.name);
    if (heading) out.push(`Heading ${heading[1]}`);
    else if (INLINE[node.name] && node.from < pos) out.push(INLINE[node.name]!);
  }
  // At the start of a heading the hidden marker is an atomic range, so the cursor can sit
  // right before the heading node; look ahead so the heading still counts.
  for (node = tree.resolveInner(pos, 1); node; node = node.parent) {
    const heading = HEADING.exec(node.name);
    if (heading && node.from === pos) {
      const label = `Heading ${heading[1]}`;
      if (!out.includes(label)) out.push(label);
    }
  }
  return out;
}

// Reports the formatting at the cursor to `onChange` whenever it changes.
export function formatReporter(onChange: (formats: string[]) => void) {
  let last = "";
  return EditorView.updateListener.of((update) => {
    const parsed = syntaxTree(update.startState) !== syntaxTree(update.state);
    if (!update.docChanged && !update.selectionSet && !update.focusChanged && !parsed) return;
    const state: EditorState = update.state;
    const formats = formatAt(syntaxTree(state), state.selection.main.head);
    const key = formats.join("|");
    if (key === last) return;
    last = key;
    onChange(formats);
  });
}
