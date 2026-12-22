import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { BrokenLinks } from "@/client/components/editor/extensions/brokenLinks";
import { NuggetService } from "@/client/services/nugget.service";

const same = (a: BrokenLinks, b: BrokenLinks) =>
  a.size === b.size && [...a].every(([id, state]) => b.get(id) === state);

// Which of a Nugget's saved links lead to the Trash or nowhere. Read again on a new location key (so
// after a delete or restore) and when `saves` changes. A failed read keeps what was marked.
export function useBrokenLinks(nuggetId: string, saves = 0): BrokenLinks {
  const location = useLocation();
  const [broken, setBroken] = useState<BrokenLinks>(new Map());

  useEffect(() => {
    let cancelled = false;
    void NuggetService.loadLinks(nuggetId).then((result) => {
      if (cancelled || result.status !== "ok") return;
      const next: BrokenLinks = new Map(
        result.data.outgoing.flatMap(({ id, state }) => (state === "live" ? [] : [[id, state] as const])),
      );
      // The same object when nothing changed, so the editor isn't reconfigured.
      setBroken((prev) => (same(prev, next) ? prev : next));
    });
    return () => {
      cancelled = true;
    };
  }, [nuggetId, saves, location.key]);

  return broken;
}
