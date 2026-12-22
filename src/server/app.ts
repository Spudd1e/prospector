import type { HTMLBundle } from "bun";
import { Elysia } from "elysia";
import { openapi } from "@elysia/openapi";
import { apiRoutes } from "./routes";
import { originPolicy, parseOrigins } from "./cors";
import { tokenPolicy } from "./token";

interface Options {
  /** The web client's HTML import. Left out, only the API is served. */
  client?: HTMLBundle;
  /** `CORS_ORIGINS`, honoured only when there is no `client`. */
  corsOrigins?: string;
  /** `API_TOKEN`. Left out, `/api` needs no token. */
  apiToken?: string;
  apiDocs?: boolean;
  warn?: (message: string) => void;
}

/** Reads `SERVE_CLIENT`. Strict, so a typo can't serve a client meant to be off. */
export function parseServeClient(value: string | undefined): boolean {
  if (!value || value === "true") return true;
  if (value === "false") return false;
  throw new Error(`SERVE_CLIENT must be "true" or "false", not "${value}"`);
}

/** What to pass `listen`. Without `HOST`, only the port, so Bun picks the address. */
export function listenOptions(port: number, host: string | undefined) {
  const hostname = host?.trim();
  return hostname ? { port, hostname } : port;
}

/** Builds the server without starting it. Must not import `src/client/`. */
export function createApp(options: Options) {
  const { client, corsOrigins, apiToken, apiDocs, warn = console.warn } = options;
  if (client && parseOrigins(corsOrigins).length) {
    warn(
      "CORS_ORIGINS is ignored while the web client is served. Set SERVE_CLIENT=false to use it.",
    );
  }

  // Elysia also registers its routes as native Bun.serve routes, which match
  // paths exactly, so /api/shafts/ or an unknown /api path would fall through to
  // the "/*" SPA route. Send everything under /api to Elysia's own router, which
  // ignores trailing slashes and 404s unknown paths, and serve the SPA natively
  // for the rest. "/*" stays out of Elysia's router, or it would match /api too (PRSP-25).
  const toElysia = (request: Request): Response | Promise<Response> =>
    app.fetch(request);

  const app = new Elysia(
    client && {
      serve: { routes: { "/api": toElysia, "/api/*": toElysia, "/*": client } },
    },
  )
    .use(originPolicy(client ? undefined : corsOrigins, warn))
    // After the origin policy, so another origin gets its 403 and a 401 keeps the CORS headers.
    .use(tokenPolicy(apiToken))
    .use(apiRoutes);

  if (apiDocs) {
    app.use(
      openapi({
        documentation: {
          info: { title: "Prospector API", version: "1.0.0" },
        },
      }),
    );
  }

  return app;
}
