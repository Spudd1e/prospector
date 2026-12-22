import type { Database } from "bun:sqlite";
import { readMigrationFiles, type MigrationMeta } from "drizzle-orm/migrator";

import { backupDatabase } from "./backup";

export const migrationsFolder = `${import.meta.dir}/migrations`;

// Same table Drizzle's own migrator uses, so drizzle-kit tooling still reads it.
const MIGRATIONS_TABLE = "__drizzle_migrations";

/**
 * Brings the database up to the latest schema. Run once at startup, before
 * any query. Leaves `PRAGMA foreign_keys` ON.
 *
 * We apply migrations ourselves rather than with Drizzle's `migrate()`: it
 * runs them in a transaction with foreign keys on, where the
 * `PRAGMA foreign_keys=OFF` in drizzle-kit's table-rebuild migrations is a
 * no-op, so `DROP TABLE` on a parent would cascade-delete its children.
 * Here foreign keys are off for the whole run, and any row left pointing at
 * a missing parent rolls the transaction back.
 *
 * With `backupDir` set, a database that holds a schema is copied there before
 * any pending migration, and nothing is migrated if the copy fails.
 */
export function migrateDatabase(
  sqlite: Database,
  folder = migrationsFolder,
  backupDir?: string,
) {
  const migrations = readMigrationFiles({ migrationsFolder: folder });
  // A no-op inside a transaction, so it's set before BEGIN.
  sqlite.run("PRAGMA foreign_keys = OFF");
  try {
    applyPendingMigrations(sqlite, migrations, backupDir);
  } finally {
    sqlite.run("PRAGMA foreign_keys = ON");
  }
}

function applyPendingMigrations(
  sqlite: Database,
  migrations: MigrationMeta[],
  backupDir?: string,
) {
  // Asked before the migrations table is created: a new database has nothing to back up.
  // The migrations table alone doesn't count: a failed first migration leaves it behind.
  const hasSchema =
    sqlite
      .query("SELECT 1 FROM sqlite_master WHERE tbl_name != ? LIMIT 1")
      .get(MIGRATIONS_TABLE) !== null;
  sqlite.run(
    `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TABLE}" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
  );
  const last = sqlite
    .query<{ created_at: number }, []>(
      `SELECT created_at FROM "${MIGRATIONS_TABLE}" ORDER BY created_at DESC LIMIT 1`,
    )
    .get();
  const pending = migrations.filter(
    (m) => !last || Number(last.created_at) < m.folderMillis,
  );
  if (pending.length === 0) return;
  // Outside the transaction: SQLite can't copy a database from inside one.
  if (backupDir && hasSchema) backupDatabase(sqlite, backupDir, Number(last?.created_at ?? 0));

  sqlite.run("BEGIN");
  try {
    for (const migration of pending) {
      for (const stmt of migration.sql) sqlite.run(stmt);
      sqlite
        .query(`INSERT INTO "${MIGRATIONS_TABLE}" (hash, created_at) VALUES (?, ?)`)
        .run(migration.hash, migration.folderMillis);
    }
    assertNoOrphans(sqlite);
    sqlite.run("COMMIT");
  } catch (error) {
    try {
      sqlite.run("ROLLBACK");
    } catch {
      // SQLite already rolled back (e.g. disk full); keep the original error.
    }
    throw error;
  }
}

function assertNoOrphans(sqlite: Database) {
  const orphans = sqlite
    .query<{ table: string; parent: string; count: number }, []>(
      `SELECT "table", parent, COUNT(*) AS count
         FROM pragma_foreign_key_check
        GROUP BY "table", parent`,
    )
    .all();
  if (orphans.length === 0) return;
  const detail = orphans
    .map((o) => `${o.count} row(s) in "${o.table}" point to a missing "${o.parent}" row`)
    .join("; ");
  throw new Error(
    `Can't migrate the database: ${detail}. Nothing was changed.`,
  );
}
