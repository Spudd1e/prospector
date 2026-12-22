// Preloaded by `bun test` (see bunfig.toml) before any test file imports the
// SQLite client, so tests never touch the real prospector.sqlite.
process.env.DB_PATH = ":memory:";
delete process.env.DB_BACKUP_DIR;
