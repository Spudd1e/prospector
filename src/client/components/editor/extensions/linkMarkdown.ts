// Pure helpers for editing an inline Markdown link `[text](url)` without raw syntax.

export type LinkParts = { text: string; url: string; title: string | null };

const LINK = /^\[((?:\\.|[^\]\\])*)\]\(\s*(<[^>]*>|[^\s)]*)(?:\s+("[^"]*"|'[^']*'))?\s*\)$/s;

// Splits the source of an inline link; null when it isn't one (e.g. reference style).
export function parseLink(source: string): LinkParts | null {
  const m = LINK.exec(source);
  if (!m) return null;
  const url = m[2]!;
  return {
    text: m[1]!,
    url: url.startsWith("<") ? url.slice(1, -1) : url,
    title: m[3] ?? null,
  };
}

// Builds link source from edited fields, escaping what would break the syntax. The
// title, if any, is kept as it was.
export function formatLink({ text, url, title }: LinkParts): string {
  let safeText = text.replace(/(\\.)|([[\]])/g, (_, esc, br) => esc ?? `\\${br}`);
  // A lone backslash at the end would escape the closing bracket.
  if (/(?:^|[^\\])(?:\\\\)*\\$/.test(safeText)) safeText += "\\";
  // A backslash in the URL would escape the closing paren or bracket, so encode it.
  const safeUrl = /[\s()<>]/.test(url)
    ? `<${url.replace(/[<>\\]/g, encodeURIComponent)}>`
    : url.replace(/\\/g, encodeURIComponent);
  return `[${safeText}](${safeUrl}${title ? ` ${title}` : ""})`;
}

// Only web and mail links are opened from the popover; anything else (javascript:, data:)
// is not.
export function isOpenableUrl(url: string): boolean {
  return /^(https?:|mailto:)/i.test(url.trim());
}
