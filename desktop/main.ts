// Electrobun's main process: starts the API with the desktop settings, opens the window, and holds
// a close or quit until the page says nothing would be lost.
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Electrobun, { BrowserWindow, Utils } from "electrobun/main";

import { createCloseGuard } from "./closeGuard";
import { placeLinuxIcon } from "./linuxIcon";
import { newToken, preloadScript, serverEnv, versionLabel, VIEW_ORIGIN } from "./settings";

const token = newToken();
const buildInfo = JSON.parse(readFileSync(path.join(import.meta.dir, "build-info.json"), "utf8"));
mkdirSync(Utils.paths.userData, { recursive: true });
Object.assign(process.env, serverEnv(Utils.paths.userData, token));

// Imported only now: it opens the database named in the environment.
const { startServer, stopServer } = await import("../src/server/start");
const app = startServer({ apiDocs: false });
const apiUrl = `http://127.0.0.1:${app.server!.port}`;
console.log(`API at ${apiUrl}, database in ${Utils.paths.userData}`);

if (process.platform === "linux") placeLinuxIcon(import.meta.dir, process.cwd());
const window = new BrowserWindow({
  title: "Prospector",
  url: `${VIEW_ORIGIN}/index.html`,
  preload: preloadScript(apiUrl, token, versionLabel(buildInfo)),
  frame: { x: 100, y: 100, width: 1280, height: 800 },
});

const guard = createCloseGuard({
  // A page without the handler (not loaded, or broken) says nothing, which brings up the prompt.
  askPage: () => window.webview.executeJavascript("window.prospectorRequestClose?.()"),
  confirmUnresponsive: async () => {
    const { response } = await Utils.showMessageBox({
      type: "warning",
      title: "Prospector isn't responding",
      message: "Close anyway? Changes that haven't been saved will be lost.",
      buttons: ["Keep open", "Close anyway"],
      defaultId: 0,
      cancelId: 0,
    });
    return response === 1;
  },
  stop: () => stopServer(app),
  quit: () => Utils.quit(),
});

// The close button (and "End task" where it closes the window), then quitting by menu or signal.
window.on("will-close", (event) => {
  if (!guard.allow()) event.response = { allow: false };
});
Electrobun.events.on("before-quit", (event) => {
  if (!guard.allow()) event.response = { allow: false };
});
window.webview.on("host-message", ({ data }) => {
  const message = data.detail as { prospectorClose?: unknown } | null;
  guard.answer(message?.prospectorClose);
});
