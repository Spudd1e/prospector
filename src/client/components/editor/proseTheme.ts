import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

// Syntax colours for fenced code, from the palette tokens so they follow the
// theme (the editor uses `theme="none"`, not a built-in dark theme). Markdown's own markers
// (#, **, `, >) are muted; the text they mark keeps the foreground colour.
export const tokenColours = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.link, tags.url], color: "var(--text-accent)" },
    { tag: tags.heading, color: "var(--text-accent)", fontWeight: "700" },
    { tag: tags.strong, fontWeight: "700" },
    { tag: tags.emphasis, fontStyle: "italic" },
    { tag: tags.strikethrough, textDecoration: "line-through" },
    { tag: tags.quote, color: "var(--muted-foreground)" },
    { tag: tags.monospace, color: "var(--heat)" },
    { tag: [tags.processingInstruction, tags.contentSeparator], color: "var(--muted-foreground)" },
    { tag: [tags.comment, tags.meta], color: "var(--muted-foreground)", fontStyle: "italic" },
    { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: "var(--text-accent)" },
    { tag: [tags.string, tags.regexp, tags.special(tags.string)], color: "var(--ok)" },
    {
      tag: [tags.number, tags.bool, tags.null, tags.atom, tags.constant(tags.name)],
      color: "var(--heat)",
    },
    { tag: [tags.function(tags.variableName), tags.labelName], color: "var(--text-accent)" },
    { tag: [tags.className, tags.typeName, tags.definition(tags.name)], color: "var(--heat)" },
    { tag: [tags.operator, tags.separator, tags.punctuation], color: "var(--muted-foreground)" },
  ]),
);

// Makes the editor read like a document, not a code editor: proportional font,
// no gutter, transparent background, comfortable line height. Colours, fonts and radii
// come from the palette tokens (styles/globals.css).
export const proseTheme = EditorView.theme({
  "&": { backgroundColor: "transparent", color: "var(--foreground)", fontSize: "1rem" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--f-body)", lineHeight: "1.7" },
  // The side padding keeps the caret at the start of a line inside the scroller, which clips it.
  ".cm-content": { padding: "0.5rem 2px", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "color-mix(in srgb, var(--primary) 30%, transparent)" },
  ".cm-md-strong": { fontWeight: "700" },
  ".cm-md-em": { fontStyle: "italic" },
  ".cm-md-code": {
    fontFamily: "var(--f-mono)",
    fontSize: "0.9em",
    backgroundColor: "var(--sunk)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius)",
    padding: "0.05em 0.3em",
  },
  ".cm-md-link": { color: "var(--text-accent)", textDecoration: "underline" },
  ".cm-md-h": {
    fontFamily: "var(--f-head)",
    fontWeight: "var(--head-wt)",
    letterSpacing: "var(--track)",
    // No text-transform: the user's headings keep the case they typed.
    lineHeight: "1.3",
    paddingTop: "0.6em",
  },
  ".cm-md-h1": { fontSize: "2em" },
  ".cm-md-h2": { fontSize: "1.6em" },
  ".cm-md-h3": { fontSize: "1.3em" },
  ".cm-md-h4": { fontSize: "1.15em" },
  ".cm-md-h5": { fontSize: "1.05em" },
  ".cm-md-h6": { fontSize: "1em", opacity: "0.8" },
  ".cm-md-quote": {
    borderLeft: "3px solid var(--border)",
    paddingLeft: "0.9em",
    color: "var(--muted-foreground)",
  },
  ".cm-md-task": { display: "inline-block", paddingRight: "0.5em" },
  ".cm-md-checkbox": {
    margin: "0",
    verticalAlign: "middle",
  },
  ".cm-md-task-done": { opacity: "0.8", textDecoration: "line-through" },
  ".cm-md-hr": {
    display: "inline-block",
    width: "100%",
    verticalAlign: "middle",
    borderTop: "1px solid var(--border)",
  },
  ".cm-md-codeblock": {
    fontFamily: "var(--f-mono)",
    fontSize: "0.9em",
    backgroundColor: "var(--sunk)",
    padding: "0 0.75em",
  },
  ".cm-md-codeblock-first": {
    borderTopLeftRadius: "var(--radius)",
    borderTopRightRadius: "var(--radius)",
    paddingTop: "0.3em",
  },
  ".cm-md-codeblock-last": {
    borderBottomLeftRadius: "var(--radius)",
    borderBottomRightRadius: "var(--radius)",
    paddingBottom: "0.3em",
  },
  ".cm-md-fence": {
    display: "inline-block",
    minHeight: "0.4em",
    fontSize: "0.75em",
    color: "var(--muted-foreground)",
  },
});
