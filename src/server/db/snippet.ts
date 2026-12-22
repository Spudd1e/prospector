import { foldedWords, unaccent, wordRuns } from "@/types/search";

const MAX_SNIPPET = 160;

// Only the start of the content is looked at (Markdown is cut well before this many characters
// survive), so the regexes below never run over a huge Nugget and stay linear.
const SOURCE_FACTOR = 12;

// Markdown as one line of plain text: block and inline markers are dropped, lines are joined and
// whitespace collapsed.
function plainText(markdown: string): string {
  return markdown
    .split("\n")
    .filter((line) => !/^\s*(```|~~~)/.test(line) && !/^\s*([-*_]\s*){3,}$/.test(line))
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, ""),
    )
    .join(" ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|[*`])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// A short plain-text preview of a Nugget's Markdown for list views, cut to `max` characters at a
// word boundary. The full content never goes over the wire for a list.
export function nuggetSnippet(content: string, max: number = MAX_SNIPPET): string {
  const text = plainText(content.slice(0, max * SOURCE_FACTOR));
  // Cut by code points so an emoji at the boundary isn't split in half.
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const cut = chars.slice(0, max).join("");
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// How well a title alone answers the search: 2 if it is exactly the words typed, 1 if it has every
// one of them (the last as a prefix), 0 otherwise.
export function titleTier(title: string, terms: string[]): 0 | 1 | 2 {
  const have = foldedWords(title);
  const wanted = terms.flatMap(foldedWords);
  if (have.join(" ") === wanted.join(" ")) return 2;
  const prefix = wanted.pop();
  if (prefix === undefined) return 0;
  const exact = new Set(have);
  return wanted.every((word) => exact.has(word)) && have.some((word) => word.startsWith(prefix)) ? 1 : 0;
}

// Where the first word matching the search starts, or -1. The last word matches as a prefix.
function firstMatch(text: string, terms: string[]): number {
  const wanted = terms.flatMap(foldedWords);
  const prefix = wanted.pop();
  if (prefix === undefined) return -1;
  const exact = new Set(wanted);
  for (const match of wordRuns(text)) {
    const word = unaccent(match[0]);
    if (exact.has(word) || word.startsWith(prefix)) return match.index;
  }
  return -1;
}

// How much Markdown either side of a match is turned into plain text.
const WINDOW = 1000;
// The share of the snippet that comes before the match.
const LEAD = 0.3;

// About `max` characters of plain text around the first matched word of the content. When the
// content has none (only the title or tags matched), the same preview as a list.
export function searchSnippet(content: string, terms: string[], max: number = MAX_SNIPPET): string {
  const at = firstMatch(content, terms);
  if (at < 0) return nuggetSnippet(content, max);
  // From a line start where one is near, so block markers are still recognised.
  const from = Math.max(content.lastIndexOf("\n", at - WINDOW / 2) + 1, at - WINDOW, 0);
  const text = plainText(content.slice(from, at + WINDOW));
  const found = firstMatch(text, terms);
  // The only match was in something the plain text drops, such as a link's address.
  if (found < 0) return nuggetSnippet(content, max);

  const chars = Array.from(text);
  const match = Array.from(text.slice(0, found)).length;
  let start = Math.max(Math.min(match - Math.floor(max * LEAD), chars.length - max), 0);
  // Start and end on whole words, never cutting off the match.
  if (start > 0) {
    const space = chars.indexOf(" ", start - 1);
    if (space >= 0 && space < match) start = space + 1;
  }
  let end = Math.min(start + max, chars.length);
  if (end < chars.length) {
    const space = chars.lastIndexOf(" ", end);
    if (space > match) end = space;
  }
  // An ellipsis only where some text was left out, not just blank lines.
  const clippedStart = start > 0 || content.slice(0, from).trim() !== "";
  const clippedEnd = end < chars.length || content.slice(at + WINDOW).trim() !== "";
  return `${clippedStart ? "…" : ""}${chars.slice(start, end).join("").trim()}${clippedEnd ? "…" : ""}`;
}
