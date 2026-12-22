import { db as drizzleDb } from "../db/drivers/sqlite/client";
import { ingotSources, ingots, nuggets, shafts, veins } from "../db/drivers/sqlite/schema";
import { apiRoutes } from "../routes";

export async function resetDb() {
  await drizzleDb.delete(ingotSources);
  await drizzleDb.delete(ingots);
  await drizzleDb.delete(nuggets);
  await drizzleDb.delete(veins);
  await drizzleDb.delete(shafts);
}

// `rawBody` sends a JSON content type with a body as-is (e.g. malformed JSON).
export function request(
  method: string,
  path: string,
  body?: unknown,
  rawBody?: string,
) {
  const payload =
    rawBody ?? (body === undefined ? undefined : JSON.stringify(body));
  return apiRoutes.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers:
        payload === undefined ? {} : { "content-type": "application/json" },
      body: payload,
    }),
  );
}
