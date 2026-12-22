import { useEffect, useMemo, useRef, useState } from "react";
import { registerUnsavedWork } from "@/client/lib/unsavedWork";
import { createAutosaver, type SaveStatus } from "./autosaver";

// Debounced auto-save for an editor. `save` must reject when the save fails.
// Pending changes are saved on unmount; call `flush` on blur.
export function useDebouncedSave(
  save: (value: string) => Promise<void>,
  delay = 800,
) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const saveRef = useRef(save);
  saveRef.current = save;

  const saver = useMemo(
    () =>
      createAutosaver({
        save: (value) => saveRef.current(value),
        delay,
        onStatus: setStatus,
      }),
    [delay],
  );

  // Registered until the save made on leaving has finished, so closing the app waits for it.
  useEffect(() => {
    // Its own entry each time: an earlier run of this effect may still be about to remove its own.
    const unregister = registerUnsavedWork({ hasUnsaved: saver.hasUnsaved, flush: saver.flush });
    return () =>
      void saver.flush().finally(() => {
        const lost = saver.hasUnsaved();
        unregister();
        // Still reported on closing, but never retried: the text may have been edited again since,
        // and the old copy would overwrite it.
        if (lost) registerUnsavedWork({ hasUnsaved: () => true, flush: async () => {} });
      });
  }, [saver]);

  // Leaving the page: save when the tab is hidden, and warn if edits are still unsaved.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void saver.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saver.hasUnsaved()) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [saver]);

  return { status, change: saver.change, flush: saver.flush };
}
