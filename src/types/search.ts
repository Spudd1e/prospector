// How a typed search matches text, shared by the server's queries and the client's list filters.

// A test for "every word of the query appears in one of these texts", ignoring case and accents.
// Words are plain text, so characters such as % and _ mean only themselves. An empty query matches
// everything.
export function wordMatcher(query: string): (...texts: string[]) => boolean {
  const words = unaccent(query).split(/\s+/).filter(Boolean);
  return (...texts) => {
    if (words.length === 0) return true;
    const haystack = unaccent(texts.join(" "));
    return words.every((word) => haystack.includes(word));
  };
}

// The words of a full-text search, for every storage driver: all must match, the last also as a
// prefix. A word with no letter or number (a lone `-`, `"` or `*`) has nothing to match and is dropped.
export function searchTerms(query: string): string[] {
  return query
    .replaceAll("\0", " ")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}\p{Co}]/u.test(word));
}

// Those words as an FTS5 MATCH expression, each quoted so that nothing typed is read as an operator.
// Null when there is nothing to search for.
export function toFtsQuery(query: string): string | null {
  const quoted = searchTerms(query).map((word) => `"${word.replaceAll('"', '""')}"`);
  return quoted.length ? `${quoted.join(" ")}*` : null;
}

// Lowercase without accents, close to how the full-text index compares words.
export const unaccent = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
// The words of a text as the index splits it, each with where it starts.
export const wordRuns = (text: string) => text.matchAll(/[\p{L}\p{N}\p{M}\p{Co}]+/gu);
export const foldedWords = (text: string) => Array.from(wordRuns(text), ([word]) => unaccent(word));
