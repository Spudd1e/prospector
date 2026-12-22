import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/drivers/sqlite/schema.ts",
  out: "./src/server/db/drivers/sqlite/migrations",
});
