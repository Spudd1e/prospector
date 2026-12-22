import { describe, expect, test } from "bun:test";

import { createApp } from "../src/server/app";
import { newToken, preloadScript, serverEnv, versionLabel, VIEW_ORIGIN } from "./settings";

test("each token is new and long", () => {
  const tokens = [newToken(), newToken()];
  expect(tokens[0]).toMatch(/^[0-9a-f]{64}$/);
  expect(tokens[0]).not.toBe(tokens[1]);
});

test("a build is labelled with its version and commit", () => {
  expect(versionLabel({ version: "1.2.3", commit: "abc1234" })).toBe("1.2.3 (abc1234)");
});

test("the server gets loopback, a free port and a database in userData", () => {
  expect(serverEnv("/data/app", "t")).toMatchObject({
    HOST: "127.0.0.1",
    PORT: "0",
    DB_PATH: "/data/app/prospector.sqlite",
    DB_BACKUP_DIR: "/data/app/backups",
  });
});

// The settings as the server reads them: only the bundled page, with the token, gets in.
test("only the bundled page may call the API, with the token", async () => {
  const env = serverEnv("/data/app", "t");
  const app = createApp({ corsOrigins: env.CORS_ORIGINS, apiToken: env.API_TOKEN });
  const send = (origin: string, token?: string) =>
    app.handle(
      new Request("http://127.0.0.1:4000/api/shafts", {
        headers: { origin, ...(token && { authorization: `Bearer ${token}` }) },
      }),
    );

  const allowed = await send(VIEW_ORIGIN, "t");
  expect(allowed.status).toBe(200);
  expect(allowed.headers.get("access-control-allow-origin")).toBe(VIEW_ORIGIN);
  expect((await send(VIEW_ORIGIN)).status).toBe(401);
  for (const origin of ["views://other", "http://main", "null"]) {
    expect((await send(origin, "t")).status).toBe(403);
  }
});

describe("preloadScript", () => {
  const run = (protocol: string, host: string) => {
    const window: Record<string, any> = {};
    new Function("window", "location", preloadScript("http://127.0.0.1:4000", 'a"b', "1.2.3 (abc1234)"))(window, {
      protocol,
      host,
    });
    return window;
  };

  test("sets the page settings on the bundled page", () => {
    const { PROSPECTOR_CLOSE_HOST, ...settings } = run("views:", "main");
    expect(PROSPECTOR_CLOSE_HOST).toBeDefined();
    expect(settings).toEqual({
      PROSPECTOR_API_URL: "http://127.0.0.1:4000",
      PROSPECTOR_API_TOKEN: 'a"b',
      PROSPECTOR_ROUTER: "memory",
      PROSPECTOR_VERSION: "1.2.3 (abc1234)",
    });
  });

  test("sends the page's close answer over Electrobun's bridge", () => {
    const window = run("views:", "main");
    const sent: unknown[] = [];
    // Added by Electrobun, possibly after this script.
    window.__electrobunSendToHost = (message: unknown) => sent.push(message);
    // The script's `window` is the one passed in, which its functions close over.
    window.PROSPECTOR_CLOSE_HOST.answer("stay");

    expect(sent).toEqual([{ prospectorClose: "stay" }]);
  });

  test.each([
    ["https:", "example.com"],
    ["https:", "main"],
    ["views:", "other"],
  ])("gives nothing to %s//%s", (protocol, host) => {
    expect(run(protocol, host)).toEqual({});
  });
});
