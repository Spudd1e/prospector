import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import type { SearchResult } from "@/types";
import { nuggetPageId } from "@/types/links";
import { findHeadings, type Heading } from "./headings";
import { formatLink } from "./linkMarkdown";

// Typing `[[` and part of a title lists matching Nuggets. Picking one replaces what was typed with an
// ordinary Markdown link; `[[` is only the trigger, not a syntax of its own. A `#` after the title
// lists that Nugget's headings instead, and `[[#` those of the document being edited. So does a `#`
// typed against a link already made, which then points at the heading picked.

export type FindNuggets = (query: string) => Promise<SearchResult[]>;
// A Nugget's title and Markdown, for its headings; null when it can't be read.
export type ReadNugget = (id: string) => Promise<{ title: string; content: string } | null>;

// How many Nuggets sharing the typed title have their headings listed.
const SAME_TITLE = 3;

const TRIGGER = /\[\[[^[\]\n]*/;
const LINK_TEXT = "((?:\\\\.|[^[\\]\\\\\\n])*?)";
const URL = "([^()\\s<>]+)";
// `[text](url)#typed` and, with the cursor at the end of the text, `[text#typed|](url)`.
const AFTER_LINK = new RegExp(`\\[${LINK_TEXT}\\]\\(${URL}\\)#([^#[\\]()]*)$`);
const IN_TEXT = new RegExp(`\\[${LINK_TEXT}#([^#[\\]]*)$`);
const REST_OF_LINK = new RegExp(`^\\]\\(${URL}\\)`);
const CODE = new Set(["InlineCode", "FencedCode", "CodeBlock"]);

function inCode(context: CompletionContext): boolean {
  for (let n = syntaxTree(context.state).resolveInner(context.pos, -1); n; n = n.parent!) {
    if (CODE.has(n.name)) return true;
    if (!n.parent) break;
  }
  return false;
}

// A backtick or `<` in a title or heading would start code or HTML that swallows the link.
const linkLabel = (text: string) => text.replace(/[\\`<]/g, "\\$&");

function nuggetPath({ shaftId, veinId, id }: SearchResult): string {
  const enc = encodeURIComponent;
  return `/shafts/${enc(shaftId!)}/veins/${enc(veinId!)}/nuggets/${enc(id)}`;
}

// The link to a Nugget search result. The address is a path, so it works on any host.
export function nuggetLink(result: SearchResult, heading?: Heading): string {
  const title = heading ? `${result.title} › ${heading.text}` : result.title;
  const url = nuggetPath(result) + (heading ? `#${heading.slug}` : "");
  return formatLink({ text: linkLabel(title), url, title: null });
}

export const ownHeadingLink = (heading: Heading) =>
  formatLink({ text: linkLabel(heading.text), url: `#${heading.slug}`, title: null });

// `rest` is how much past the cursor is replaced too.
function option(label: string, detail: string, insert: string, rest = 0): Completion {
  return {
    label,
    detail,
    apply: (view, _completion, from, to) => {
      // Take the `]]` that bracket closing added after the cursor with it.
      const closing = rest || (view.state.sliceDoc(to, to + 2) === "]]" ? 2 : 0);
      view.dispatch({
        changes: { from, to: to + closing, insert },
        selection: { anchor: from + insert.length },
        userEvent: "input.complete",
      });
    },
  };
}

// The detail tells apart Nuggets with the same title.
const place = (r: SearchResult) => `${r.shaftTitle} › ${r.veinTitle}`;
const nuggetOption = (r: SearchResult) => option(r.title, place(r), nuggetLink(r));

const matching = (headings: Heading[], typed: string) => {
  const wanted = typed.trim().toLowerCase();
  return headings.filter((h) => h.text.toLowerCase().includes(wanted));
};

function ownHeadingOptions(context: CompletionContext, typed: string): Completion[] {
  const { doc } = context.state;
  const line = doc.lineAt(context.pos);
  // Without the line being typed on: a heading there changes its slug once it holds the link, so it
  // must neither be listed nor count towards the numbering of the others.
  const headings = findHeadings(doc.sliceString(0, line.from) + doc.sliceString(line.to));
  return matching(headings, typed).map((h) => option(h.text, "This Nugget", ownHeadingLink(h)));
}

// For `Title#heading`. A title may hold a `#` itself, so Nuggets titled with the whole of what was
// typed come first.
async function headingOptions(
  query: string,
  find: FindNuggets,
  read: ReadNugget,
): Promise<Completion[]> {
  const hash = query.lastIndexOf("#");
  const title = query.slice(0, hash).trim().toLowerCase();
  const [whole, titled] = await Promise.all([find(query), find(title)]);
  const exact = titled.filter((r) => r.title.toLowerCase() === title);
  const named = whole.filter((r) => r.title.toLowerCase().includes(query.toLowerCase()));
  // With no Nugget of exactly that title, the best match stands in, unless what was typed is part of
  // a title itself.
  const targets =
    exact.length > 0 ? exact.slice(0, SAME_TITLE) : named.length > 0 ? [] : titled.slice(0, 1);
  const headings = await Promise.all(
    targets.map(async (target) => {
      const nugget = await read(target.id);
      return matching(findHeadings(nugget?.content ?? ""), query.slice(hash + 1)).map((h) =>
        option(h.text, `${target.title} · ${place(target)}`, nuggetLink(target, h)),
      );
    }),
  );
  return [...named.map(nuggetOption), ...headings.flat()];
}

// A `#` against a link to a Nugget: its headings, each rewriting the link to point there.
async function linkHeadingOptions(
  context: CompletionContext,
  read: ReadNugget,
): Promise<CompletionResult | null> {
  const line = context.state.doc.lineAt(context.pos);
  const before = context.state.sliceDoc(line.from, context.pos);
  const after = AFTER_LINK.exec(before);
  const inText = after ? null : IN_TEXT.exec(before);
  const rest = inText && REST_OF_LINK.exec(context.state.sliceDoc(context.pos, line.to));
  const match = after ?? inText;
  const url = after ? after[2]! : rest?.[1];
  const id = url ? nuggetPageId(url) : null;
  // After `!` it is an image, and after `\` no link at all.
  if (!match || !url || !id || /[!\\]$/.test(before.slice(0, match.index))) return null;

  const nugget = await read(id);
  if (!nugget) return null;
  const text = match[1]!;
  const typed = after ? after[3]! : inText![2]!;
  // Text that is still the Nugget's title, with or without a heading, follows the new heading; text
  // someone wrote is kept.
  const title = linkLabel(nugget.title);
  const isTitle = text === title || text.startsWith(`${title} › `);
  const options = matching(findHeadings(nugget.content), typed).map((h) => {
    const link = formatLink({
      text: isTitle ? linkLabel(`${nugget.title} › ${h.text}`) : text,
      url: `${url.split("#")[0]}#${h.slug}`,
      title: null,
    });
    return option(h.text, nugget.title, link, rest?.[0].length);
  });
  if (context.aborted || options.length === 0) return null;
  return { from: line.from + match.index, options, filter: false };
}

export function nuggetCompletionSource(find: FindNuggets, read: ReadNugget) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    if (context.state.readOnly || inCode(context)) return null;
    const typed = context.matchBefore(TRIGGER);
    if (!typed) return linkHeadingOptions(context, read);
    // After `!` the link would be an image, and after `\` no link at all.
    if (/[!\\]/.test(context.state.sliceDoc(Math.max(0, typed.from - 1), typed.from))) return null;
    const query = typed.text.slice(2).trim();
    if (!query) return null;
    const nuggets = async () => (await find(query)).map(nuggetOption);
    let options: Completion[];
    if (query.startsWith("#")) {
      options = ownHeadingOptions(context, query.slice(1));
      // A title may itself start with `#`.
      if (options.length === 0 && query.length > 1) options = await nuggets();
    } else {
      options = query.includes("#") ? await headingOptions(query, find, read) : await nuggets();
    }
    if (context.aborted || options.length === 0) return null;
    // Not filtered again here: they are already matched and ordered.
    return { from: typed.from, options, filter: false };
  };
}

// Added to the language's own completions, which the editor's basic setup already shows.
export const nuggetCompletion = (find: FindNuggets, read: ReadNugget) => [
  markdownLanguage.data.of({ autocomplete: nuggetCompletionSource(find, read) }),
  // The list's own colours are light only, so it takes the app's.
  EditorView.theme({
    ".cm-tooltip.cm-tooltip-autocomplete": {
      background: "var(--popover)",
      color: "var(--popover-foreground)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius)",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
      background: "var(--accent)",
      color: "var(--accent-foreground)",
    },
    ".cm-completionDetail": { opacity: "0.7" },
  }),
];
