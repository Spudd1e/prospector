import type { TrashRepository } from "./db/repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RETENTION_DAYS = 30;

/** Days to keep records in the Trash, from TRASH_RETENTION_DAYS (default 30). */
export function retentionDays(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_RETENTION_DAYS;
  const days = Number(value);
  // The last check rejects values so large the cutoff falls outside JS's date range.
  if (!(days > 0) || Number.isNaN(retentionCutoff(new Date(), days).getTime())) {
    throw new Error(`TRASH_RETENTION_DAYS must be a positive number of days, got "${value}"`);
  }
  return days;
}

/** Records that went to the Trash before this are purged. */
export function retentionCutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

/**
 * Purges expired Trash now and then every 24 hours. Idempotent. Throws on an
 * invalid TRASH_RETENTION_DAYS before scheduling anything. Returns a function
 * that stops the schedule.
 */
export function startTrashSweep(trash: TrashRepository, env = Bun.env): () => void {
  const days = retentionDays(env.TRASH_RETENTION_DAYS);
  const sweep = async () => {
    try {
      const purged = await trash.purgeExpired(retentionCutoff(new Date(), days));
      if (purged > 0) console.log(`🗑️  Purged ${purged} record(s) older than ${days} days from the Trash`);
    } catch (error) {
      console.error("Trash sweep failed:", error);
    }
  };
  void sweep();
  // unref: a pending sweep never keeps the process alive on shutdown.
  const timer = setInterval(sweep, DAY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
