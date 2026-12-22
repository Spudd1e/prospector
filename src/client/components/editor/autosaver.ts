// "unsaved": changed since the last save, waiting for the debounce or a retry.
export type SaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error";

type Timer = ReturnType<typeof setTimeout>;

export type AutosaverOptions = {
  save: (value: string) => Promise<void>; // rejects when the save fails
  delay: number;
  onStatus: (status: SaveStatus) => void;
  // Injectable so tests don't wait on real time.
  setTimer?: (fn: () => void, ms: number) => Timer;
  clearTimer?: (timer: Timer) => void;
};

// Saves the latest value `delay` ms after the last change. Saves never overlap: a change
// made during a save is saved right after it. A failed save keeps the value, shows
// "error", and is retried on the next change or flush.
export function createAutosaver({
  save,
  delay,
  onStatus,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}: AutosaverOptions) {
  let pending: string | undefined;
  let timer: Timer | undefined;
  let running: Promise<void> | undefined;

  const run = (): Promise<void> => {
    if (running) return running;
    running = (async () => {
      try {
        while (pending !== undefined) {
          const value = pending;
          pending = undefined;
          onStatus("saving");
          try {
            await save(value);
          } catch {
            // A newer value arrived during the save: try that one now. Otherwise keep
            // this value for a retry on the next change or flush.
            if (pending !== undefined) continue;
            pending = value;
            onStatus("error");
            return;
          }
        }
        onStatus("saved");
      } finally {
        running = undefined;
      }
    })();
    return running;
  };

  const cancelTimer = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
  };

  return {
    // True while a change is waiting or a save is in flight.
    hasUnsaved: () => pending !== undefined || running !== undefined,
    change(value: string) {
      pending = value;
      onStatus("unsaved");
      cancelTimer();
      timer = setTimer(() => {
        timer = undefined;
        void run();
      }, delay);
    },
    // Save now if anything is waiting (blur, unmount); resolves when nothing is in flight.
    async flush() {
      cancelTimer();
      if (pending !== undefined) await run();
      else await running;
    },
  };
}
