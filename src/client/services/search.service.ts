import type { SearchResult } from "@/types";
import { app } from "./index";
import { failed, toLoadResult, type LoadResult } from "./loadResult";

// The best matches across Shafts, Veins, Nuggets and Ingots.
const search = async (q: string): Promise<LoadResult<{ items: SearchResult[] }>> => {
  try {
    return toLoadResult<{ items: SearchResult[] }>(await app.api.search.get({ query: { q } }));
  } catch {
    return failed();
  }
};

// Live Nuggets whose title matches, best first.
const nuggetTitles = async (q: string): Promise<LoadResult<{ items: SearchResult[] }>> => {
  try {
    const query = { q, nuggetTitles: true };
    return toLoadResult<{ items: SearchResult[] }>(await app.api.search.get({ query }));
  } catch {
    return failed();
  }
};

export const SearchService = { search, nuggetTitles };
