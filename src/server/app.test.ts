import { afterEach, describe, expect, test } from "bun:test";
import client from "./test/client.html";
import { createApp, listenOptions, parseServeClient } from "./app";

const LISTED = "http://app.example:5173";

let running: ReturnType<typeof createApp> | undefined;
async function stop() {
  await running?.stop(true);
  running = undefined;
}
afterEach(stop);

// Listens for real: `app.handle` skips Bun's native routes, including the client's "/*".
function start(options: Parameters<typeof createApp>[0]) {
  const warnings: string[] = [];
  const app = createApp({ ...options, warn: (message) => warnings.push(message) });
  app.listen(0);
  running = app;
  const url = `http://localhost:${app.server!.port}`;
  const get = (path: string, origin?: string) =>
    fetch(`${url}${path}`, { headers: origin ? { origin } : {} });
  return { url, get, warnings };
}

describe("parseServeClient", () => {
  test("serves unless told false", () => {
    for (const value of [undefined, "", "true"]) expect(parseServeClient(value)).toBe(true);
    expect(parseServeClient("false")).toBe(false);
  });

  test.each(["False", "0", "no", " false"])("refuses %p", (value) => {
    expect(() => parseServeClient(value)).toThrow("SERVE_CLIENT");
  });
});

describe("listenOptions", () => {
  test.each([undefined, "", " "])("passes only the port for a host of %p", (host) => {
    expect(listenOptions(3000, host)).toBe(3000);
  });

  test.each([
    ["with the client", client],
    ["without it", undefined],
  ])("limits the server to the host (%s)", async (_, page) => {
    // Without a host the server answers on [::1], so the refusal below is down to the host.
    const open = start({ client: page });
    const openPort = new URL(open.url).port;
    expect((await fetch(`http://[::1]:${openPort}/api/shafts`)).status).toBe(200);
    await stop();

    running = createApp({ client: page });
    running.listen(listenOptions(0, "127.0.0.1"));
    const { port } = running.server!;
    expect((await fetch(`http://127.0.0.1:${port}/api/shafts`)).status).toBe(200);
    // Another loopback address, which a server listening on every address would answer.
    await expect(fetch(`http://[::1]:${port}/api/shafts`)).rejects.toThrow();
  });
});

describe("createApp with the client", () => {
  test("serves the client outside /api and the API under it", async () => {
    const { get, warnings } = start({ client });
    for (const path of ["/", "/shafts/anything"]) {
      expect(await (await get(path)).text()).toContain("test client page");
    }
    expect((await get("/api/shafts")).status).toBe(200);
    expect((await get("/api/shafts/")).status).toBe(200);
    expect((await get("/api/unknown")).status).toBe(404);
    expect(warnings).toEqual([]);
  });

  test("ignores CORS_ORIGINS, with a single warning", async () => {
    const { url, get, warnings } = start({
      client,
      corsOrigins: `${LISTED},localhost:5173,*`,
    });
    expect((await get("/api/shafts", url)).status).toBe(200);
    const res = await get("/api/shafts", LISTED);
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(warnings).toEqual([expect.stringContaining("CORS_ORIGINS is ignored")]);
  });
});

describe("createApp without the client", () => {
  test("serves the API only", async () => {
    const { get } = start({});
    for (const path of ["/", "/shafts/anything", "/openapi"]) {
      expect((await get(path)).status).toBe(404);
    }
    expect((await get("/api/shafts")).status).toBe(200);
    expect((await get("/api/shafts/")).status).toBe(200);
    expect((await get("/api/unknown")).status).toBe(404);
  });

  test("accepts a listed origin", async () => {
    const { get, warnings } = start({ corsOrigins: LISTED });
    const res = await get("/api/shafts", LISTED);
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(LISTED);
    expect((await get("/api/shafts", "http://evil.example")).status).toBe(403);
    expect(warnings).toEqual([]);
  });
});

describe("API docs", () => {
  test.each([
    ["with the client", client],
    ["without it", undefined],
  ])("are served only when asked for (%s)", async (_, page) => {
    const off = await (await start({ client: page }).get("/openapi/json")).text();
    expect(off).not.toContain("Prospector API");
    await stop();

    const on = await (await start({ client: page, apiDocs: true }).get("/openapi/json")).text();
    expect(on).toContain("Prospector API");
  });
});
