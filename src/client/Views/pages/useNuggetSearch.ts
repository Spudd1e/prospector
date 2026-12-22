import { NuggetService } from "@/client/services/nugget.service";
import type { NuggetLocatedSummary, NuggetQuery } from "@/types";
import { usePagedList } from "./usePagedList";

// The cross-Vein Nugget list for a query.
export const useNuggetSearch = (query: NuggetQuery) =>
  usePagedList<NuggetLocatedSummary>(JSON.stringify(query), (cursor) =>
    NuggetService.searchNuggets(cursor ? { ...query, cursor } : query),
  );
