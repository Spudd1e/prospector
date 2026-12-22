import type { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join, parse } from "node:path";

const KEPT = 3;

/**
 * Copies the database into `dir` as `<name>-<version>.sqlite`, `version` being the last migration
 * applied to it, and keeps the newest three. Named by version, a retried upgrade replaces its own
 * backup rather than pushing out older ones. Throws if the copy can't be written.
 */
export function backupDatabase(sqlite: Database, dir: string, version: number) {
  const { name } = parse(sqlite.filename);
  // Padded so that the names sort in version order.
  const file = join(dir, `${name}-${String(version).padStart(15, "0")}.sqlite`);
  // Written aside and renamed, so a half-written copy never passes for a backup.
  const partial = `${file}.partial`;
  try {
    mkdirSync(dir, { recursive: true });
    rmSync(partial, { force: true });
    // A consistent copy, including anything still in a write-ahead log.
    sqlite.query("VACUUM INTO ?").run(partial);
    renameSync(partial, file);
  } catch (error) {
    throw new Error(`Can't back up the database to ${file}, so it wasn't upgraded.`, {
      cause: error,
    });
  }
  prune(dir, name);
}

// The new backup is already written, so failing to remove an old one doesn't stop the upgrade.
function prune(dir: string, name: string) {
  try {
    const backups = readdirSync(dir)
      .filter((f) => f.startsWith(`${name}-`) && /^\d{15}\.sqlite$/.test(f.slice(name.length + 1)))
      .sort();
    for (const old of backups.slice(0, -KEPT)) rmSync(join(dir, old));
  } catch (error) {
    console.warn(`Couldn't remove old database backups in ${dir}`, error);
  }
}
