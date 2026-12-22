import { markdownLanguage } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";

// A heading is addressed by a slug of its text, so `<page>#slug` or a bare `#slug` links to it.
// Nothing is written into the Markdown: renaming a heading changes its slug.

export type Heading = { text: string; slug: string; from: number };

// Syntax inside a heading line that isn't part of what it says.
const isSyntax = (name: string, parent: string) =>
  name.endsWith("Mark") ||
  name === "HTMLTag" ||
  ((name === "URL" || name === "LinkTitle" || name === "LinkLabel") &&
    (parent === "Link" || parent === "Image"));

function slugOf(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/** The headings outside code, in document order. Repeats are numbered `-2`, `-3`. */
export function findHeadings(markdown: string): Heading[] {
  const found: Heading[] = [];
  const used = new Set<string>();
  markdownLanguage.parser.parse(markdown).iterate({
    enter: (node) => {
      if (!/^(ATX|Setext)Heading\d$/.test(node.name)) return;
      const skip: { from: number; to: number }[] = [];
      node.node.cursor().iterate((child) => {
        if (isSyntax(child.name, child.node.parent?.name ?? "")) {
          skip.push({ from: child.from, to: child.to });
          return false;
        }
        // The backslash of an escape such as `\*`.
        if (child.name === "Escape") skip.push({ from: child.from, to: child.from + 1 });
      });
      let text = "";
      let at = node.from;
      for (const { from, to } of skip) {
        text += markdown.slice(at, from);
        at = to;
      }
      text = (text + markdown.slice(at, node.to)).replace(/\s+/g, " ").trim();

      const base = slugOf(text);
      if (!base) return false;
      let slug = base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
      used.add(slug);
      found.push({ text, slug, from: node.from });
      return false;
    },
  });
  return found;
}

// A fragment as written in a link or read from the address, which may be percent-encoded.
function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment).toLowerCase();
  } catch {
    return fragment.toLowerCase();
  }
}

export const findHeading = (markdown: string, fragment: string): Heading | null =>
  findHeadings(markdown).find((h) => h.slug === decodeFragment(fragment)) ?? null;

/** Scrolls to the heading; to the top of the document when there is none by that name. */
export function scrollToHeading(view: EditorView, fragment: string) {
  const heading = findHeading(view.state.doc.toString(), fragment);
  if (heading) {
    view.dispatch({ effects: EditorView.scrollIntoView(heading.from, { y: "start", yMargin: 16 }) });
  } else {
    view.dom.closest("article, section")?.scrollIntoView({ block: "start" });
  }
}
