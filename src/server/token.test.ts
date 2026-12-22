import { afterEach, describe, expect, test } from "bun:test";
import { connect } from "node:net";
import { createApp } from "./app";
import client from "./test/client.html";

const TOKEN = "s3cret-token";
const ALLOWED = "http://app.example:5173";
const bearer = { authorization: `Bearer ${TOKEN}` };

let running: ReturnType<typeof createApp> | undefined;
afterEach(async () => {
  await running?.stop(true);
  running = undefined;
});

// Listens for real: with a client, /api reaches Elysia through Bun's native routes.
function start(options: Parameters<typeof createApp>[0]) {
  const app = createApp(options);
  app.listen(0);
  running = app;
  const url = `http://localhost:${app.server!.port}`;
  return (path: string, init?: RequestInit) => fetch(`${url}${path}`, init);
}

describe("with a token configured", () => {
  test.each([
    ["no header", {}],
    ["a wrong token", { authorization: "Bearer wrong" }],
    ["a longer token", { authorization: `Bearer ${TOKEN}x` }],
    ["no scheme", { authorization: TOKEN }],
    ["an empty token", { authorization: "Bearer " }],
  ] as [string, Record<string, string>][])("refuses %s", async (_, headers) => {
    const send = start({ apiToken: TOKEN });
    for (const path of ["/api", "/api/shafts", "/api/shafts/", "/api/unknown"]) {
      const res = await send(path, { headers });
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toBe("Bearer");
    }
  });

  test("a refused write is not run", async () => {
    const send = start({ apiToken: TOKEN });
    const title = "Written without a token";
    const res = await send("/api/shafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    expect(res.status).toBe(401);
    expect(await (await send("/api/shafts", { headers: bearer })).text()).not.toContain(title);
  });

  test.each([
    ["with the client", client],
    ["without it", undefined],
  ])("accepts the right token (%s)", async (_, page) => {
    const send = start({ client: page, apiToken: TOKEN });
    expect((await send("/api/shafts", { headers: bearer })).status).toBe(200);
    expect((await send("/api/shafts")).status).toBe(401);
  });

  // Sent by hand: `fetch` won't send a made-up `Host`, which shifts where Elysia reads the path from.
  test.each(["a", "ab", "abc"])("refuses a prefixed path under a Host of %p", async (host) => {
    start({ apiToken: TOKEN });
    for (const target of ["/X/api/shafts", "/XX/api/shafts", "/XXXX/api/shafts"]) {
      const response = await new Promise<string>((resolve) => {
        let data = "";
        const socket = connect(running!.server!.port!, "127.0.0.1", () =>
          socket.write(`GET ${target} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`),
        );
        socket.on("data", (chunk) => (data += chunk));
        socket.on("close", () => resolve(data));
      });
      expect(response).toMatch(/^HTTP\/1\.1 (401|404) /);
    }
  });

  // The check reads the path itself, so a spelling the router accepts must not slip past it.
  test.each(["//api/shafts", "/%61pi/shafts", "/API/shafts", "/api%2Fshafts"])(
    "serves no data at %s without it",
    async (path) => {
      const res = await start({ apiToken: TOKEN })(path);
      expect(res.status).not.toBe(200);
    },
  );

  test("lets an allowed origin preflight without it", async () => {
    const res = await start({ apiToken: TOKEN, corsOrigins: ALLOWED })("/api/shafts", {
      method: "OPTIONS",
      headers: { origin: ALLOWED, "access-control-request-method": "PATCH" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(res.headers.get("access-control-allow-headers")).toContain("Authorization");
  });

  test("lets an allowed origin read the refusal", async () => {
    const send = start({ apiToken: TOKEN, corsOrigins: ALLOWED });
    const res = await send("/api/shafts", { headers: { origin: ALLOWED } });
    expect(res.status).toBe(401);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
  });

  test("still refuses another origin that has it", async () => {
    const send = start({ apiToken: TOKEN, corsOrigins: ALLOWED });
    const res = await send("/api/shafts", {
      headers: { ...bearer, origin: "http://evil.example" },
    });
    expect(res.status).toBe(403);
  });
});

test.each([undefined, "", "  "])("a token of %p leaves the API open", async (apiToken) => {
  expect((await start({ apiToken })("/api/shafts")).status).toBe(200);
});
