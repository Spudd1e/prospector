import { useEffect, useState } from "react";
import { NuggetService } from "@/client/services/nugget.service";
import type { NuggetSummary } from "@/types";

const DELAY_MS = 200;

type Answer = { query: string; ids: Set<string> };

/**
 * Which of a Vein's Nuggets match the typed text, asked of the server so that titles and whole
 * content are matched as the smelt page matches them. The last answer is kept while the next is on
 * its way; `ids` is null when there is nothing to narrow by.
 */
export function useVeinFilter(veinId: string, text: string, nuggets: NuggetSummary[] | null) {
  const query = text.trim();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    if (!query) return setAnswer(null);
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await NuggetService.searchNuggets({ veinId, q: query, all: true });
      if (cancelled) return;
      if (result.status !== "ok") return setFailed(true);
      setAnswer({ query, ids: new Set(result.data.items.map((n) => n.id)) });
    }, DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `nuggets`, so a change to the list, such as a rename, is matched again.
  }, [veinId, query, nuggets, attempt]);

  const current = query ? answer : null;
  return {
    ids: current?.ids ?? null,
    // The text `ids` answers, which may be behind what is typed.
    answered: current?.query ?? "",
    failed,
    retry: () => setAttempt((a) => a + 1),
  };
}
