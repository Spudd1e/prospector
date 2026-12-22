import { createHash, timingSafeEqual } from "node:crypto";
import { Elysia } from "elysia";

import { isApi } from "./cors";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * With `API_TOKEN` set, `/api` requires `Authorization: Bearer <token>`. This is
 * not user authentication. `OPTIONS` is let through: a browser sends preflights
 * without the header, and no route runs on it.
 */
export function tokenPolicy(value: string | undefined) {
  const app = new Elysia();
  const token = value?.trim();
  if (!token) return app;

  // Digests have one length, which timingSafeEqual needs.
  const expected = digest(`Bearer ${token}`);
  return app.onRequest(({ request, set }) => {
    if (request.method === "OPTIONS" || !isApi(request.url)) return;
    const given = request.headers.get("authorization") ?? "";
    if (timingSafeEqual(digest(given), expected)) return;
    set.status = 401;
    set.headers["www-authenticate"] = "Bearer";
    return { error: "Missing or wrong access token" };
  });
}
