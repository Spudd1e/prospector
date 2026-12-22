import { describe, expect, test } from "bun:test";
import { Elysia } from "elysia";
import { originPolicy, parseOrigins } from "./cors";
import { apiRoutes } from "./routes";

const ALLOWED = "http://app.example:5173";
const OTHER = "http://evil.example";

function build(value: string | undefined) {
  const warnings: string[] = [];
  const app = new Elysia()
    .use(originPolicy(value, (message) => warnings.push(message)))
    .use(apiRoutes);
  const send = (method: string, origin?: string, path = "/api/shafts", body?: object) => {
    const headers = new Headers();
    if (origin !== undefined) headers.set("origin", origin);
    if (method === "OPTIONS") headers.set("access-control-request-method", "PATCH");
    if (body) headers.set("content-type", "application/json");
    return app.handle(
      new Request(`http://localhost:3000${path}`, {
        method,
        headers,
        body: body && JSON.stringify(body),
      }),
    );
  };
  return { send, warnings };
}

const corsHeaders = (res: Response) =>
  [...res.headers.keys()].filter((name) => name.startsWith("access-control-"));

describe("parseOrigins", () => {
  test("unset or empty gives no entries", () => {
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins(" , ")).toEqual([]);
  });

  test("trims spaces and a trailing slash, and keeps scheme and port", () => {
    const entries = parseOrigins(" http://a.example:8080/ , https://B.example ");
    expect(entries.flatMap((e) => e.origins)).toEqual([
      "http://a.example:8080",
      "https://b.example",
    ]);
  });

  test("accepts a custom scheme", () => {
    expect(parseOrigins("views://main")).toEqual([
      { entry: "views://main", origins: ["views://main"] },
    ]);
  });

  test("flags questionable entries", () => {
    expect(parseOrigins("*,localhost:5173,http://a.example/app,http://")).toEqual([
      { entry: "*", origins: [], issue: "wildcard" },
      {
        entry: "localhost:5173",
        origins: ["http://localhost:5173", "https://localhost:5173"],
        issue: "no-scheme",
      },
      { entry: "http://a.example/app", origins: [], issue: "path" },
      { entry: "http://", origins: [], issue: "invalid" },
    ]);
  });
});

describe("originPolicy", () => {
  test("lets through the server's own pages and requests without an Origin", async () => {
    const { send } = build(undefined);
    for (const origin of [undefined, "http://localhost:3000", "https://localhost:3000"]) {
      const res = await send("GET", origin);
      expect(res.status).toBe(200);
      expect(corsHeaders(res)).toEqual([]);
    }
  });

  test("with a list, still serves its own pages and refuses another port", async () => {
    const { send } = build(ALLOWED);
    const own = await send("GET", "http://localhost:3000");
    expect(own.status).toBe(200);
    expect(own.headers.get("access-control-allow-origin")).toBeNull();
    expect((await send("GET", "http://localhost:3001")).status).toBe(403);
  });

  test("gives an allowed origin CORS headers without credentials", async () => {
    const res = await build(ALLOWED).send("GET", ALLOWED);
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  test("answers an allowed origin's preflight", async () => {
    const res = await build(ALLOWED).send("OPTIONS", ALLOWED);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(res.headers.get("access-control-allow-headers")).toBe("Content-Type, Authorization");
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
  });

  test("preflight allows every method the routes use", async () => {
    const res = await build(ALLOWED).send("OPTIONS", ALLOWED);
    const allowed = res.headers.get("access-control-allow-methods")!.split(", ");
    const used = [...new Set(apiRoutes.routes.map((route) => route.method))];
    expect(used.length).toBeGreaterThan(1);
    expect(allowed).toEqual(expect.arrayContaining(used));
  });

  test.each([
    ["with a list", ALLOWED],
    ["unset", undefined],
    ["empty", ""],
  ])("refuses other origins and their preflight (%s)", async (_, value) => {
    const { send } = build(value);
    for (const origin of [OTHER, "https://app.example:5173", "null"]) {
      for (const method of ["GET", "OPTIONS"]) {
        const res = await send(method, origin);
        expect(res.status).toBe(403);
        expect(corsHeaders(res)).toEqual([]);
      }
    }
  });

  test("a refused write changes nothing", async () => {
    const { send } = build(undefined);
    const title = "Written cross-origin";
    const res = await send("POST", OTHER, "/api/shafts", { title });
    expect(res.status).toBe(403);
    expect(await (await send("GET")).text()).not.toContain(title);
  });

  test("leaves paths outside /api alone", async () => {
    const res = await build(ALLOWED).send("GET", OTHER, "/other");
    expect(res.status).toBe(404);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("a scheme-less entry matches http and https only", async () => {
    const { send, warnings } = build("localhost:5173");
    expect((await send("GET", "http://localhost:5173")).status).toBe(200);
    expect((await send("GET", "https://localhost:5173")).status).toBe(200);
    expect((await send("GET", "views://localhost:5173")).status).toBe(403);
    expect(warnings).toEqual([expect.stringContaining('"localhost:5173"')]);
  });

  test.each(["*", "http://a.example/app"])("warns about %s and allows nothing", async (entry) => {
    const { send, warnings } = build(entry);
    expect((await send("GET", "http://a.example")).status).toBe(403);
    expect(warnings).toEqual([expect.stringContaining(`"${entry}"`)]);
  });
});
