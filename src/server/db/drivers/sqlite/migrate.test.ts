import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { Database } from "bun:sqlite";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";

import { migrateDatabase, migrationsFolder } from "./migrate";

const foreignKeys = (sqlite: Database, table: string) =>
  sqlite
    .query<{ table: string; on_delete: string }, []>(`PRAGMA foreign_key_list(${table})`)
    .all()
    .map((fk) => `${fk.table}:${fk.on_delete}`);

const schemaSnapshot = (sqlite: Database) =>
  sqlite.query("SELECT name, sql FROM sqlite_master ORDER BY name").all();

const tables = (sqlite: Database) =>
  sqlite
    .query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((r) => r.name);

const appliedMigrations = (sqlite: Database) =>
  sqlite.query("SELECT hash FROM __drizzle_migrations").all().length;

const foreignKeysOn = (sqlite: Database) =>
  sqlite.query<{ foreign_keys: number }, []>("PRAGMA foreign_keys").get()?.foreign_keys;

const migrationCount = readMigrationFiles({ migrationsFolder }).length;

/** A migrated database with one shaft → vein → nugget. */
function seededDb() {
  const sqlite = new Database(":memory:");
  migrateDatabase(sqlite);
  sqlite.run(`INSERT INTO shafts (id, title, createdAt, updatedAt) VALUES ('s1', 'S', 'x', 'x')`);
  sqlite.run(`INSERT INTO veins (id, title, shaftId, createdAt, updatedAt) VALUES ('v1', 'V', 's1', 'x', 'x')`);
  sqlite.run(
    `INSERT INTO nuggets (id, title, content, veinId, tags, createdAt, updatedAt) VALUES ('n1', 'N', '', 'v1', '[]', 'x', 'x')`,
  );
  return sqlite;
}

// A copy of the real migrations plus one extra migration.
const tmp = mkdtempSync(join(tmpdir(), "prospector-migrations-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
function folderWithExtraMigration(tag: string, statements: string[], base = migrationsFolder) {
  const folder = join(tmp, tag);
  cpSync(base, folder, { recursive: true });
  const journalPath = join(folder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const last = journal.entries.at(-1);
  journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag });
  writeFileSync(journalPath, JSON.stringify(journal));
  writeFileSync(join(folder, `${tag}.sql`), statements.join("\n--> statement-breakpoint\n"));
  return folder;
}

const VEIN_COLUMNS = '"id", "title", "shaftId", "createdAt", "updatedAt", "kind", "deletedAt", "deletionRootId"';

describe("migrateDatabase", () => {
  test("creates the schema on a fresh database", () => {
    const sqlite = new Database(":memory:");
    migrateDatabase(sqlite);

    expect(tables(sqlite)).toEqual(
      expect.arrayContaining(["shafts", "veins", "nuggets", "__drizzle_migrations"]),
    );
    expect(foreignKeys(sqlite, "veins")).toEqual(["shafts:CASCADE"]);
    expect(foreignKeys(sqlite, "nuggets")).toEqual(["veins:CASCADE"]);
    expect(appliedMigrations(sqlite)).toBe(migrationCount);
    expect(foreignKeysOn(sqlite)).toBe(1);
  });

  // Written by hand: regenerating the baseline, or a migration that rebuilds `nuggets`, loses them.
  test("leaves the search triggers on every indexed table", () => {
    const sqlite = new Database(":memory:");
    migrateDatabase(sqlite);

    expect(
      sqlite
        .query<{ name: string }, []>("SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name")
        .all()
        .map((t) => t.name),
    ).toEqual(
      ["ingots", "nuggets", "shafts", "veins"].flatMap((table) =>
        ["delete", "insert", "update"].map((event) => `${table}_search_${event}`),
      ),
    );
  });

  test("is a no-op when run again", () => {
    const sqlite = seededDb();
    migrateDatabase(sqlite);

    expect(sqlite.query("SELECT id FROM nuggets").all()).toEqual([{ id: "n1" }]);
    expect(appliedMigrations(sqlite)).toBe(migrationCount);
  });

  test("a later migration that rebuilds a parent table keeps its children", () => {
    const sqlite = seededDb();
    // The way drizzle-kit rebuilds a SQLite table: create, copy, drop, rename.
    const folder = folderWithExtraMigration("9999_rebuild_veins", [
      "PRAGMA foreign_keys=OFF;",
      `CREATE TABLE \`__new_veins\` (
        \`id\` text PRIMARY KEY NOT NULL, \`title\` text NOT NULL, \`shaftId\` text NOT NULL,
        \`createdAt\` text NOT NULL, \`updatedAt\` text NOT NULL, \`kind\` text DEFAULT 'vein' NOT NULL,
        \`deletedAt\` text, \`deletionRootId\` text,
        FOREIGN KEY (\`shaftId\`) REFERENCES \`shafts\`(\`id\`) ON UPDATE no action ON DELETE cascade
      );`,
      `INSERT INTO \`__new_veins\`(${VEIN_COLUMNS}) SELECT ${VEIN_COLUMNS} FROM \`veins\`;`,
      "DROP TABLE `veins`;",
      "ALTER TABLE `__new_veins` RENAME TO `veins`;",
      "PRAGMA foreign_keys=ON;",
    ]);

    migrateDatabase(sqlite, folder);

    expect(appliedMigrations(sqlite)).toBe(migrationCount + 1);
    expect(sqlite.query("SELECT id FROM nuggets").all()).toEqual([{ id: "n1" }]);
    expect(foreignKeys(sqlite, "nuggets")).toEqual(["veins:CASCADE"]);
    expect(foreignKeysOn(sqlite)).toBe(1);
  });

  // The baseline is frozen from v1.0: this is what upgrading a user's database looks like.
  test("upgrading a database from the baseline keeps every table's rows and the search index", () => {
    const sqlite = seededDb();
    sqlite.run(`INSERT INTO ingots (id, title, createdAt, updatedAt) VALUES ('i1', 'I', 'x', 'x')`);
    sqlite.run(`INSERT INTO ingot_sources (ingotId, nuggetId, position) VALUES ('i1', 'n1', 0)`);
    sqlite.run(
      `INSERT INTO nuggets (id, title, content, veinId, tags, createdAt, updatedAt) VALUES ('n2', 'Other', 'target', 'v1', '[]', 'x', 'x')`,
    );
    sqlite.run(`INSERT INTO nugget_links (sourceId, targetId) VALUES ('n1', 'n2')`);
    const rows = () =>
      ["shafts", "veins", "nuggets", "nugget_links", "ingots", "ingot_sources"].map(
        (t) => sqlite.query(`SELECT * FROM ${t} ORDER BY 1, 2`).all(),
      );
    const before = rows();
    const found = (word: string) =>
      sqlite
        .query<{ id: string }, [string]>(
          `SELECT s.id FROM nuggets_fts f JOIN search_rows s ON s.rowid = f.rowid WHERE nuggets_fts MATCH ?`,
        )
        .all(word);
    expect(found("target")).toEqual([{ id: "n2" }]);

    // A column added the way drizzle-kit adds one, then a parent-table rebuild.
    const folder = folderWithExtraMigration("9999_upgrade", [
      "ALTER TABLE `ingots` ADD `extra` text;",
      "PRAGMA foreign_keys=OFF;",
      `CREATE TABLE \`__new_veins\` (
        \`id\` text PRIMARY KEY NOT NULL, \`title\` text NOT NULL, \`shaftId\` text NOT NULL,
        \`createdAt\` text NOT NULL, \`updatedAt\` text NOT NULL, \`kind\` text DEFAULT 'vein' NOT NULL,
        \`deletedAt\` text, \`deletionRootId\` text,
        FOREIGN KEY (\`shaftId\`) REFERENCES \`shafts\`(\`id\`) ON UPDATE no action ON DELETE cascade
      );`,
      `INSERT INTO \`__new_veins\`(${VEIN_COLUMNS}) SELECT ${VEIN_COLUMNS} FROM \`veins\`;`,
      "DROP TABLE `veins`;",
      "ALTER TABLE `__new_veins` RENAME TO `veins`;",
      "PRAGMA foreign_keys=ON;",
    ]);
    migrateDatabase(sqlite, folder);

    // The new column is the only difference in the rows.
    const after = rows();
    expect(after.map((t) => t.length)).toEqual(before.map((t) => t.length));
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after[5]).toEqual(before[5]);
    expect(after[4]).toEqual(before[4]!.map((r) => ({ ...(r as object), extra: null })));
    expect(foreignKeys(sqlite, "veins")).toEqual(["shafts:CASCADE"]);
    expect(foreignKeys(sqlite, "nuggets")).toEqual(["veins:CASCADE"]);
    expect(sqlite.query("PRAGMA foreign_key_check").all()).toEqual([]);
    // Existing content is still searchable, and the triggers still index new content.
    expect(found("target")).toEqual([{ id: "n2" }]);
    sqlite.run(
      `INSERT INTO nuggets (id, title, content, veinId, tags, createdAt, updatedAt) VALUES ('n3', 'New', 'fresh', 'v1', '[]', 'x', 'x')`,
    );
    expect(found("fresh")).toEqual([{ id: "n3" }]);
  });

  test("a migration that leaves orphaned rows is rolled back and not recorded", () => {
    const sqlite = seededDb();
    const before = schemaSnapshot(sqlite);
    // Foreign keys are off during migrations, so this doesn't cascade.
    const folder = folderWithExtraMigration("9999_orphan_veins", [
      "DELETE FROM `shafts`;",
      "ALTER TABLE `veins` ADD `extra` text;",
    ]);

    expect(() => migrateDatabase(sqlite, folder)).toThrow(
      /1 row\(s\) in "veins" point to a missing "shafts" row/,
    );

    expect(schemaSnapshot(sqlite)).toEqual(before);
    expect(sqlite.query("SELECT id FROM shafts").all()).toEqual([{ id: "s1" }]);
    expect(appliedMigrations(sqlite)).toBe(migrationCount);
    expect(foreignKeysOn(sqlite)).toBe(1);
  });
});

describe("backup before migrating", () => {
  let run = 0;
  /** A database file with one nugget, and a backup folder that doesn't exist yet. */
  function fileDb() {
    const dir = join(tmp, `backup-${++run}`);
    mkdirSync(dir);
    const path = join(dir, "data.sqlite");
    const seed = seededDb();
    seed.query("VACUUM INTO ?").run(path);
    seed.close();
    return { sqlite: new Database(path), backups: join(dir, "backups") };
  }
  const addTable = (tag: string, base?: string) =>
    folderWithExtraMigration(tag, [`CREATE TABLE ${tag} (id text);`], base);
  const files = (dir: string) => (existsSync(dir) ? readdirSync(dir).sort() : []);

  test("writes a copy holding the data and schema from before the upgrade", () => {
    const { sqlite, backups } = fileDb();
    const before = schemaSnapshot(sqlite);
    sqlite.run("PRAGMA journal_mode = WAL");
    sqlite.run("UPDATE nuggets SET title = 'latest'");

    migrateDatabase(sqlite, addTable("copied"), backups);

    expect(files(backups)).toHaveLength(1);
    const copy = new Database(join(backups, files(backups)[0]!));
    expect(schemaSnapshot(copy)).toEqual(before);
    expect(copy.query("SELECT title FROM nuggets").all()).toEqual([{ title: "latest" }]);
    expect(appliedMigrations(copy)).toBe(migrationCount);
    expect(appliedMigrations(sqlite)).toBe(migrationCount + 1);
  });

  test("makes none when nothing is pending", () => {
    const { sqlite, backups } = fileDb();
    migrateDatabase(sqlite, migrationsFolder, backups);
    expect(files(backups)).toEqual([]);
  });

  test("makes none for a new, empty database", () => {
    const backups = join(tmp, "backup-new");
    migrateDatabase(new Database(join(tmp, "new.sqlite")), migrationsFolder, backups);
    expect(files(backups)).toEqual([]);
  });

  test("makes none when retrying a new database whose first migration failed", () => {
    const sqlite = new Database(join(tmp, "retry.sqlite"));
    const backups = join(tmp, "backup-retry");
    const broken = folderWithExtraMigration("broken_first", ["CREATE TABLE nuggets (id text);"]);

    expect(() => migrateDatabase(sqlite, broken, backups)).toThrow("nuggets");
    migrateDatabase(sqlite, migrationsFolder, backups);
    expect(files(backups)).toEqual([]);
  });

  test("replaces a half-written copy left by an earlier run", () => {
    const { sqlite, backups } = fileDb();
    const { created_at } = sqlite
      .query<{ created_at: number }, []>("SELECT max(created_at) AS created_at FROM __drizzle_migrations")
      .get()!;
    mkdirSync(backups);
    const name = `data-${String(created_at).padStart(15, "0")}.sqlite`;
    writeFileSync(join(backups, `${name}.partial`), "half");

    migrateDatabase(sqlite, addTable("after_crash"), backups);
    expect(files(backups)).toEqual([name]);
  });

  test("still upgrades when an old backup can't be removed", () => {
    const { sqlite, backups } = fileDb();
    // Folders named like old backups: removing one as a file fails.
    for (const n of [1, 2, 3]) {
      mkdirSync(join(backups, `data-00000000000000${n}.sqlite`), { recursive: true });
    }
    const warn = spyOn(console, "warn").mockImplementation(() => {});

    migrateDatabase(sqlite, addTable("unpruned"), backups);

    expect(appliedMigrations(sqlite)).toBe(migrationCount + 1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test("keeps the last three, leaving other files alone", () => {
    const { sqlite, backups } = fileDb();
    let folder = addTable("upgrade1");
    migrateDatabase(sqlite, folder, backups);
    const first = files(backups)[0]!;
    writeFileSync(join(backups, "data-mine.sqlite"), "");
    for (const tag of ["upgrade2", "upgrade3", "upgrade4"]) {
      folder = addTable(tag, folder);
      migrateDatabase(sqlite, folder, backups);
    }

    const kept = files(backups).filter((f) => f !== "data-mine.sqlite");
    expect(kept).toHaveLength(3);
    expect(kept).not.toContain(first);
    expect(files(backups)).toContain("data-mine.sqlite");
  });

  test("a retried upgrade replaces its own copy", () => {
    const { sqlite, backups } = fileDb();
    const broken = folderWithExtraMigration("broken", ["CREATE TABLE nuggets (id text);"]);

    expect(() => migrateDatabase(sqlite, broken, backups)).toThrow("nuggets");
    expect(() => migrateDatabase(sqlite, broken, backups)).toThrow("nuggets");
    expect(files(backups)).toHaveLength(1);
  });

  test("doesn't upgrade when the backup fails", () => {
    const { sqlite, backups } = fileDb();
    const before = schemaSnapshot(sqlite);
    // A file where the folder should be.
    writeFileSync(backups, "");

    expect(() => migrateDatabase(sqlite, addTable("blocked"), backups)).toThrow(
      "wasn't upgraded",
    );
    expect(schemaSnapshot(sqlite)).toEqual(before);
    expect(appliedMigrations(sqlite)).toBe(migrationCount);
    expect(foreignKeysOn(sqlite)).toBe(1);
  });
});
