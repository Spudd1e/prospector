import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";

import { migrateDatabase } from "./migrate";
import * as schema from "./schema";

const sqlite = new Database(Bun.env.DB_PATH ?? "prospector.sqlite", {
  create: true,
});
migrateDatabase(sqlite, undefined, Bun.env.DB_BACKUP_DIR || undefined);

export const db = drizzle(sqlite, { schema });

export const closeDatabase = () => sqlite.close();
