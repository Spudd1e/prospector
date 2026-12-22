# Markdown editor with in-pane live preview

**Status:** Implemented
**Epic:** PRSP-10

## Goal

Deliver the MVP's **Markdown editor** pillar ([product.md → MVP scope](../product.md#mvp-scope-v10)):
write a Nugget's content as Markdown and see it rendered as you type, in the same pane. `## hello`
becomes a Heading 2 the moment it's typed. (The source toggle was later removed, PRSP-262.)

Today the Nugget page (PRSP-22) shows `content` as plain text and there is no way to edit it.

## Design

### Principles

- **Markdown is the source of truth.** The editor reads and writes one Markdown string, the existing
  `Nugget.content`. No new data model, API or migration: saving is `PATCH /api/nuggets/:id` with
  `{ content }`.
- **Edited inline.** Content is edited on the Nugget page, not in a modal. Title, tags, move and delete
  stay in the details dialog (PRSP-63).
- **Extensible by composition.** Every feature, including the core ones, is an extension.

### Engine

CodeMirror 6 (D1). It parses Markdown into a syntax tree as you type, which live preview
decorates, and its extension system is the plugin mechanism. New client dependencies:
`@uiw/react-codemirror`, `@codemirror/lang-markdown`, `@codemirror/language-data`.

### Component

`src/client/components/editor/MarkdownEditor.tsx`:

```ts
type MarkdownEditorProps = {
  value: string;
  onChange?: (markdown: string) => void;
  extensions?: Extension[];   // CodeMirror extensions appended after the built-in ones
  readOnly?: boolean;
};
```

It stays a thin wrapper: no fetching and no save logic. Built-in features live in
`src/client/components/editor/extensions/`, one module each (`livePreview`, `taskList`,
`headingAnchors`, `codeBlocks`). Future addons are further modules passed through `extensions`:
`[[wiki-link]]` autocomplete (a completion source), `![[transclusion]]` embeds (widget decorations),
slash commands, a Connections hook. The core doesn't change for them.

### Live preview

A `livePreview` extension walks the Markdown syntax tree for the visible range and applies decorations:

- Block and inline styling (heading size, bold, italic, inline code, link text) applies on every line
  as soon as it's typed.
- Syntax markers (`##`, `**`, `` ` ``, `[](…)`, `>`, `- [ ]`) are always hidden, on the cursor line too, so
  nothing shifts while editing (as built in PRSP-67). Hidden markers are marked atomic so the cursor moves
  over them cleanly. The exceptions are a link and a fenced code block's fences, which show raw while the
  cursor is inside.
- Only the viewport is decorated, so long Nuggets stay fast.
- Tables and images are left as styled raw text until a later story.

### Source toggle (removed in PRSP-262)

A button in the editor's corner switches between live preview and source mode (Markdown with syntax
highlighting). It reconfigures the `livePreview` extension in place (a CodeMirror compartment), so the
cursor and undo history survive. The choice is remembered in `localStorage`, default live. Source mode
is also the escape hatch if live preview ever misrenders some Markdown.

### Auto-save

A `useDebouncedSave(save, delay)` hook in `src/client/components/editor/`: saves about 800 ms after the
last edit, and on blur and unmount, with a Saved / Saving / Error status shown by the editor. The timing
logic is a plain function with a unit test. The Nugget page supplies `save`, which calls a new
`NuggetService.updateNugget(id, { content })`. Saves are last-write-wins: with one user and no
collaboration (post-MVP) there is nothing to merge.

### Out of scope

`[[wiki links]]` belong to the Linking stage. Ingots (PRSP-88) show their source Nuggets read only and
have no editor of their own; this design only guarantees that `readOnly` plus the same extensions can
render Nugget content later.

## Decisions

### D1. Editor engine
- **Options:** (a) CodeMirror 6 with live-preview decorations; (b) Tiptap/ProseMirror (WYSIWYG) with Markdown
  import/export; (c) plain textarea with a side preview (`react-markdown`, `remark-gfm`, `rehype-highlight`).
- **Chosen:** (a). Markdown stays the stored string and live preview is an extension over CodeMirror's syntax tree.
- **Why:** the text saved is exactly what the user wrote, which wiki links and heading
  anchors need; (b) regenerates Markdown from a document tree, so formatting can change on save; (c) isn't the
  in-pane experience the product wants. Costs: live preview is custom code we maintain (about 150-250 lines for
  the MVP set), tables and images are deferred (post-MVP), and rendering Nugget content outside an editor (Ingots)
  will reuse a read-only editor instance or need its own renderer.

## Alternatives considered

The rich-text editor and plain-textarea options are covered in D1.

## Rollout

1. **Editor core:** CodeMirror with Markdown source highlighting, the `extensions` prop, the source/live
   toggle shell, `useDebouncedSave` and `NuggetService.updateNugget`, wired into the Nugget page, with an
   e2e test that an edit persists after reload. Adds the three dependencies.
2. **Live preview v1:** headings, bold, italic, inline code and links, with markers hidden off the
   cursor line.
3. **Live preview v2:** task-list checkboxes, blockquotes, horizontal rules and highlighted code blocks.
4. **Tables and images in live preview** (`post-mvp`): moved out of the epic to PRSP-69.
5. **Added later:** a read-only formatting chip showing the format at the cursor (PRSP-71) and a popover to
   edit a link's text and URL (PRSP-72).

No migrations. Steps 2–4 depend on step 1; each is otherwise independent.

**Checkpoint: look-and-feel spike.** Before step 1 is built out, its first commit is a small spike: a
prose theme (proportional font, no gutter) with live styling for headings and bold, reviewed in the
browser. The question is whether CodeMirror can feel like a document rather than a code editor. If it
can't, stop and reopen D1 in this doc (the alternative is a ProseMirror editor such as
Tiptap, which makes Markdown an import/export format) before any more of the editor is built.
