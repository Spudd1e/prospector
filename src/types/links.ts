// Links between Nuggets are ordinary Markdown: `[text](url)` or a bare URL, where the URL is a Nugget
// page. Only the Nugget id at the end identifies the target, so a link survives a move, and the host
// is ignored.

const PATH =
  "/shafts/[^/\\s()<>\\[\\]\"'`]+/veins/[^/\\s()<>\\[\\]\"'`]+/nuggets/" +
  "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/?(?![\\w/-])";
const HOST = "https?://[^/\\s()<>\\[\\]\"'`]+";

// A link's destination, absolute or relative, and a URL standing on its own.
const DESTINATION = new RegExp(`\\]\\(\\s*<?(?:${HOST})?${PATH}`, "iy");
const BARE = new RegExp(`${HOST}${PATH}`, "iy");
const WHOLE = new RegExp(`^(?:${HOST})?(${PATH})(?:[?#].*)?$`, "i");

/** The in-app path of a URL that is a Nugget page, on whatever host; null for any other. */
export const nuggetPagePath = (url: string): string | null => WHOLE.exec(url.trim())?.[1] ?? null;

/** The id of the Nugget whose page a URL is; null for any other URL. */
export const nuggetPageId = (url: string): string | null =>
  WHOLE.exec(url.trim())?.[2]?.toLowerCase() ?? null;

// Any list and quote markers before a line's own text.
const CONTAINERS = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*[ \t]*/;
const FENCE_OPEN = /^(?:(`{3,})[^`]*|(~{3,}).*)$/;

const quoteDepth = (prefix: string) => prefix.split(">").length - 1;

// The stretches of text in which a code span or link can open and close: one paragraph, list item,
// heading or quoted block. Fenced code blocks are left out altogether.
function inlineBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  let start = -1;
  let depth = 0;
  let fence: { marker: string; depth: number } | null = null;
  let offset = 0;
  const end = (at: number) => {
    if (start >= 0) blocks.push(markdown.slice(start, at));
    start = -1;
  };

  for (const line of markdown.split("\n")) {
    const at = offset;
    offset += line.length + 1;
    const prefix = CONTAINERS.exec(line)![0];
    const text = line.slice(prefix.length).trimEnd();
    const lineDepth = quoteDepth(prefix);

    if (fence) {
      // Leaving the quote that holds a fence closes it too.
      if (lineDepth >= fence.depth) {
        const closing = line.replace(/^[ \t>]*/, "").trimEnd();
        if (closing.startsWith(fence.marker) && closing === closing[0]!.repeat(closing.length)) {
          fence = null;
        }
        continue;
      }
      fence = null;
    }

    const opening = FENCE_OPEN.exec(text);
    if (opening) {
      end(at);
      fence = { marker: opening[1] ?? opening[2]!, depth: lineDepth };
      continue;
    }
    if (text === "") {
      end(at);
      continue;
    }
    const heading = /^#{1,6}(\s|$)/.test(text);
    if (heading || lineDepth !== depth || /[-*+.)]/.test(prefix)) end(at);
    if (start < 0) start = at;
    depth = lineDepth;
    if (heading) end(at + line.length);
  }
  end(markdown.length);
  return blocks;
}

// Where the code span opened by the backtick run at `from` ends: just past the next run of the same
// length, or -1 when there is none and the backticks are plain text.
function codeSpanEnd(block: string, from: number, length: number): number {
  const runs = /`+/g;
  runs.lastIndex = from + length;
  for (let run = runs.exec(block); run; run = runs.exec(block)) {
    if (run[0].length === length) return runs.lastIndex;
  }
  return -1;
}

/** The ids of the Nuggets linked to outside code, each once, in the order first written. */
export function findNuggetIds(markdown: string): string[] {
  const ids = new Set<string>();
  for (const block of inlineBlocks(markdown)) {
    let i = 0;
    // Backtick run lengths with no closer left in this block, so each is searched for only once.
    const unclosed = new Set<number>();
    // Unmatched `[`s: a `](` with none before it is plain text, not a link.
    let open = 0;
    while (i < block.length) {
      if (block[i] === "\\") {
        i += 2;
        continue;
      }
      if (block[i] === "`") {
        let length = 1;
        while (block[i + length] === "`") length++;
        const close = unclosed.has(length) ? -1 : codeSpanEnd(block, i, length);
        if (close < 0) unclosed.add(length);
        i = close < 0 ? i + length : close;
        continue;
      }
      if (block[i] === "[") open++;
      const closes = block[i] === "]" && open > 0;
      if (closes) open--;
      const pattern = closes ? DESTINATION : BARE;
      pattern.lastIndex = i;
      const match = pattern.exec(block);
      if (match) {
        ids.add(match[1]!.toLowerCase());
        i = pattern.lastIndex;
      } else {
        i++;
      }
    }
  }
  return [...ids];
}
