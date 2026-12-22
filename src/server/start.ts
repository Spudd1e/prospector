import type { HTMLBundle } from "bun";

import { createApp, listenOptions } from "./app";
import { db } from "./db/drivers";
import { closeDatabase } from "./db/drivers/sqlite/client";
import { startTrashSweep } from "./trash-sweep";

/**
 * Starts the API, and the web client when given one, from the environment. Importing this opens the
 * database, so a caller that sets `DB_PATH` itself has to import it afterwards.
 */
export function startServer({ client, apiDocs }: { client?: HTMLBundle; apiDocs: boolean }) {
  const app = createApp({
    client,
    corsOrigins: Bun.env.CORS_ORIGINS,
    apiToken: Bun.env.API_TOKEN,
    apiDocs,
  });
  app.listen(listenOptions(Number(Bun.env.PORT ?? 3000), Bun.env.HOST));

  // `bun --hot` re-runs this module but keeps globalThis: stop the previous
  // sweep so reloads don't stack schedules.
  const hot = globalThis as { stopTrashSweep?: () => void };
  hot.stopTrashSweep?.();
  hot.stopTrashSweep = startTrashSweep(db.trash);

  return app;
}

// Requests still running get this long before the database is closed under them.
const STOP_TIMEOUT_MS = 2000;

/** Stops the Trash sweep and the server, then closes the database. */
export async function stopServer(app: ReturnType<typeof startServer>) {
  (globalThis as { stopTrashSweep?: () => void }).stopTrashSweep?.();
  await Promise.race([app.stop(), Bun.sleep(STOP_TIMEOUT_MS)]);
  closeDatabase();
}
