// What would be lost if the app closed now. Whatever holds changes registers itself, and a host
// that is about to close asks here first (see CloseGuard).

export type UnsavedWork = {
  hasUnsaved: () => boolean;
  // Set by what saves itself. Without it, only the person can save, with a Save button.
  flush?: () => Promise<void>;
};

// "unsaved": changes waiting on a Save button. "failed": a save that should have happened didn't.
export type CloseCheck = "clean" | "unsaved" | "failed";

const SAVE_TIMEOUT_MS = 5000;
const registered = new Set<UnsavedWork>();

export function registerUnsavedWork(work: UnsavedWork): () => void {
  registered.add(work);
  return () => void registered.delete(work);
}

/** Saves what saves itself, waiting at most `timeoutMs`, and says what is still unsaved. */
export async function checkBeforeClose(timeoutMs = SAVE_TIMEOUT_MS): Promise<CloseCheck> {
  const saving = [...registered].filter((work) => work.flush);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(saving.map((work) => work.flush!())),
    new Promise((done) => (timer = setTimeout(done, timeoutMs))),
  ]);
  clearTimeout(timer);
  if (saving.some((work) => work.hasUnsaved())) return "failed";
  return [...registered].some((work) => work.hasUnsaved()) ? "unsaved" : "clean";
}
