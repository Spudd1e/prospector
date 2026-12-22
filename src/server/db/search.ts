// What every storage driver's search shares. A driver only finds and scores matches (SearchIndex);
// reading the query, merging the kinds and shaping the results happens here.
// `test/searchContract.ts` checks both.
import { searchTerms, type SearchKind, type SearchResult } from "@/types";
import type { SearchRepository } from "./repository";
import { searchSnippet, titleTier } from "./snippet";

// How much a match in each field counts when ranking.
export const SEARCH_WEIGHTS = {
  shaft: { title: 1 },
  vein: { title: 1 },
  nugget: { title: 10, tags: 5, content: 1 },
  ingot: { title: 10, description: 2 },
} as const;

export type SearchHit = Omit<SearchResult, "kind" | "snippet"> & {
  // The text to cut the snippet from; "" for a record with none.
  content: string;
  // Higher is a better match.
  score: number;
  updatedAt: string;
};

/**
 * One finder per kind of result. Each returns up to `limit` live records (none in the Trash or
 * under a trashed parent) matching every term, the last term also as a prefix, ignoring case and
 * accents. A term is plain text, never query syntax. Best first by SEARCH_WEIGHTS, ties by newest
 * `updatedAt`. A Vein carries its Shaft, a Nugget its Vein and Shaft. `terms` is never empty (see
 * `searchTerms`).
 *
 * With `titleOnly`, every term must be in the title, and titles no longer than the typed words (so
 * an exact title) come before longer ones, so the limit can't cut them.
 */
export type SearchIndex = Record<
  SearchKind,
  (terms: string[], limit: number, options: { titleOnly: boolean }) => Promise<SearchHit[]>
>;

export function searchRepository(index: SearchIndex): SearchRepository {
  return {
    async search(q, { limit, nuggetTitles = false }) {
      const terms = searchTerms(q);
      if (terms.length === 0) return [];
      // Title matches are asked for separately, so better scoring text can't push them past the
      // limit. They come last, so their score is the one kept for a record found both ways.
      const found = await Promise.all(
        (nuggetTitles ? [true] : [false, true]).flatMap((titleOnly) =>
          (nuggetTitles ? (["nugget"] as const) : (Object.keys(index) as SearchKind[])).map(async (kind) =>
            (await index[kind](terms, limit, { titleOnly })).map((hit) => ({ kind, ...hit })),
          ),
        ),
      );
      const unique = new Map(found.flat().map((hit) => [hit.id, hit]));
      return Array.from(unique.values(), (hit) => ({ ...hit, tier: titleTier(hit.title, terms) }))
        .sort(
          (a, b) =>
            b.tier - a.tier ||
            b.score - a.score ||
            b.updatedAt.localeCompare(a.updatedAt) ||
            b.id.localeCompare(a.id),
        )
        .slice(0, limit)
        .map(({ content, score, updatedAt, tier, ...result }) => ({
          ...result,
          snippet: searchSnippet(content, terms),
        }));
    },
  };
}
