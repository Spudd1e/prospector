import { SqliteDriver } from "./sqlite/driver";
import type { StorageRepository } from "../repository";

function createRepository(): StorageRepository {
  switch (Bun.env.DB_DRIVER) {
    case "sqlite":
      return new SqliteDriver();
    default:
      return new SqliteDriver();
  }
}

export const db: StorageRepository = createRepository();
