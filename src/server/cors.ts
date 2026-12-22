import { cors } from "@elysia/cors";
import { Elysia } from "elysia";

type Issue = "wildcard" | "no-scheme" | "path" | "invalid";

export interface OriginEntry {
  entry: string;
  /** The origins this entry matches, normalised by `normalise`. */
  origins: string[];
  issue?: Issue;
}

// Not `URL.origin`, which is "null" for custom schemes.
function normalise(origin: string): string | null {
  try {
    const { protocol, host } = new URL(origin);
    return host ? `${protocol}//${host}` : null;
  } catch {
    return null;
  }
}

function parseEntry(entry: string): OriginEntry {
  if (entry === "*") return { entry, origins: [], issue: "wildcard" };
  const bare = entry.replace(/(?<![:/])\/$/, "");
  const hasScheme = bare.includes("://");
  const authority = hasScheme ? bare.slice(bare.indexOf("://") + 3) : bare;
  if (/[/?#]/.test(authority)) return { entry, origins: [], issue: "path" };
  const candidates = hasScheme ? [bare] : [`http://${bare}`, `https://${bare}`];
  const origins = candidates.map(normalise).filter((o) => o !== null);
  if (!origins.length) return { entry, origins, issue: "invalid" };
  return hasScheme ? { entry, origins } : { entry, origins, issue: "no-scheme" };
}

/** Parses `CORS_ORIGINS`, noting anything questionable without acting on it. */
export function parseOrigins(value: string | undefined): OriginEntry[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(parseEntry);
}

const WARNINGS: Record<Issue, string> = {
  wildcard: "is ignored: allowing any origin is not supported",
  "no-scheme": "has no scheme: allowing it on both http and https",
  path: "has a path, so it can never match an origin",
  invalid: "is not an origin, so it can never match",
};

// What happens to a questionable entry is decided here only: warn and carry on.
function reportIssues(entries: OriginEntry[], warn: (message: string) => void) {
  for (const { entry, issue } of entries) {
    if (issue) warn(`CORS_ORIGINS entry "${entry}" ${WARNINGS[issue]}`);
  }
}

const underApi = (path: string) => path === "/api" || path.startsWith("/api/");

/**
 * Whether a request URL is for the API, by either reading of it. Elysia's router takes the path from
 * the first "/" at or after index 11, so with a very short `Host` it routes `/xx/api/shafts` to
 * `/api/shafts`, while the URL's own path is not under `/api`.
 */
export function isApi(url: string): boolean {
  const start = url.indexOf("/", 11);
  const query = url.indexOf("?", start + 1);
  const routed = url.slice(start, query === -1 ? undefined : query);
  return underApi(routed) || underApi(new URL(url).pathname);
}

/**
 * Limits browser access to `/api` to the server's own pages and the origins in
 * `CORS_ORIGINS`. Requests without an `Origin` header (not from another website)
 * are let through: this is not authentication.
 */
export function originPolicy(
  value: string | undefined,
  warn: (message: string) => void = console.warn,
) {
  const entries = parseOrigins(value);
  reportIssues(entries, warn);
  const allowed = new Set(entries.flatMap((e) => e.origins));
  const isListed = (origin: string) => allowed.has(normalise(origin) ?? "");

  // CORS headers only stop a browser reading the response, so an unlisted
  // origin is also refused, before its request can change anything.
  const app = new Elysia().onRequest(({ request, set }) => {
    const origin = request.headers.get("origin");
    if (origin === null) return;
    if (!isApi(request.url) || isListed(origin)) return;
    const url = new URL(request.url);
    // Hosts only: behind a TLS proxy the server sees http for an https page.
    if (URL.canParse(origin) && new URL(origin).host === url.host) return;
    // The CORS plugin puts default headers on every response.
    for (const name of Object.keys(set.headers)) {
      if (name.startsWith("access-control-")) delete set.headers[name];
    }
    set.status = 403;
    return { error: "Origin not allowed" };
  });

  if (!allowed.size) return app;
  return app.use(
    cors({
      origin: (request) =>
        isApi(request.url) && isListed(request.headers.get("origin") ?? ""),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      exposeHeaders: [],
      credentials: false,
    }),
  );
}
