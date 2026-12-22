import { useEffect, useState } from "react";
import { TagService } from "@/client/services/tag.service";

// The tags in use, for a filter that can only pick from them: a failed load has to be said, and
// retried. Reloads when `refreshKey` changes.
export function useKnownTags(refreshKey?: string) {
  const [known, setKnown] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void TagService.listTags().then((loaded) => {
      setFailed(loaded === null);
      if (loaded) setKnown(loaded);
    });
  }, [refreshKey, attempt]);

  return { known, failed, retry: () => setAttempt((a) => a + 1) };
}
