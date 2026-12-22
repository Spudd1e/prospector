import { foldedWords, unaccent, searchTerms, wordRuns } from "@/types/search";

export type HighlightPart = { text: string; match: boolean };

// How many characters of `word` make up `prefix` once folded: accents can make the two differ.
function prefixLength(word: string, prefix: string): number {
  let length = 0;
  let folded = "";
  for (const char of word) {
    // Keep a combining accent with its letter.
    if (folded.length >= prefix.length && !/\p{M}/u.test(char)) break;
    folded += unaccent(char);
    length += char.length;
  }
  return length;
}

// `text` cut into plain and matched parts, as search matches it: whole words ignoring case and
// accents, the last word of the query also as the start of a word. The parts are plain strings to
// render as text, never HTML, and join back to `text`.
export function highlightParts(text: string, query: string): HighlightPart[] {
  const wanted = searchTerms(query).flatMap(foldedWords);
  const prefix = wanted.pop();
  const exact = new Set(wanted);
  const parts: HighlightPart[] = [];
  let done = 0;
  if (prefix !== undefined) {
    for (const { 0: word, index } of wordRuns(text)) {
      const folded = unaccent(word);
      const length = exact.has(folded)
        ? word.length
        : folded.startsWith(prefix)
          ? prefixLength(word, prefix)
          : 0;
      if (!length) continue;
      if (index > done) parts.push({ text: text.slice(done, index), match: false });
      parts.push({ text: text.slice(index, index + length), match: true });
      done = index + length;
    }
  }
  if (done < text.length) parts.push({ text: text.slice(done), match: false });
  return parts;
}
