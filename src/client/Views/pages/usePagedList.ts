import { useEffect, useRef, useState } from "react";
import { appendNew } from "@/client/lib/smeltSearch";
import type { LoadResult } from "@/client/services/loadResult";

type Batch<T> = { items: T[]; total: number; nextCursor: string | null };

type Results<T> = Batch<T> & {
  // Which query these answer, so one search's rows never show under another's.
  key: string;
  failed: boolean;
};

// A batched list from the API, growing with loadMore. `key` names the query `fetchBatch` asks.
export function usePagedList<T extends { id: string }>(
  key: string,
  fetchBatch: (cursor?: string) => Promise<LoadResult<Batch<T>>>,
) {
  const [results, setResults] = useState<Results<T> | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(key);
  latest.current = key;

  useEffect(() => {
    let cancelled = false;
    setLoadingMore(false);
    setMoreFailed(false);
    void fetchBatch().then((result) => {
      if (cancelled) return;
      setResults(
        result.status === "ok"
          ? { ...result.data, key, failed: false }
          : { items: [], total: 0, nextCursor: null, key, failed: true },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const current = results?.key === key ? results : null;

  const loadMore = async () => {
    if (!current?.nextCursor) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const result = await fetchBatch(current.nextCursor);
    if (latest.current !== key) return;
    setLoadingMore(false);
    if (result.status !== "ok") return setMoreFailed(true);
    setResults({
      ...result.data,
      items: appendNew(current.items, result.data.items),
      key,
      failed: false,
    });
  };

  return {
    // Null while loading.
    items: current && !current.failed ? current.items : null,
    total: current?.total ?? 0,
    failed: !!current?.failed,
    retry: () => {
      setResults(null);
      setAttempt((a) => a + 1);
    },
    hasMore: !!current?.nextCursor,
    loadMore,
    loadingMore,
    moreFailed,
  };
}
