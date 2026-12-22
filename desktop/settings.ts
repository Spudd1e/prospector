// The desktop values for the generic server and page settings. No Electrobun imports, so this is
// tested without it.
import { randomBytes } from "node:crypto";
import path from "node:path";

/** Where the bundled page is loaded from: `views://main/index.html`. */
export const VIEW_HOST = "main";
export const VIEW_ORIGIN = `views://${VIEW_HOST}`;

/** What the settings dialog calls this build, such as `0.1.0 (abc1234)`. */
export const versionLabel = ({ version, commit }: { version: string; commit: string }) =>
  `${version} (${commit})`;

export const newToken = () => randomBytes(32).toString("hex");

/** The server's environment. It replaces whatever the launching shell had set. */
export function serverEnv(userData: string, token: string) {
  return {
    HOST: "127.0.0.1",
    PORT: "0",
    DB_DRIVER: "sqlite",
    DB_PATH: path.join(userData, "prospector.sqlite"),
    DB_BACKUP_DIR: path.join(userData, "backups"),
    CORS_ORIGINS: VIEW_ORIGIN,
    API_TOKEN: token,
  };
}

/**
 * Sets the page's runtime settings before its scripts run. It runs on whatever the window shows, so
 * it checks it is on the app's own page before handing out the token.
 */
export function preloadScript(apiUrl: string, token: string, version: string): string {
  const settings = {
    PROSPECTOR_API_URL: apiUrl,
    PROSPECTOR_API_TOKEN: token,
    PROSPECTOR_ROUTER: "memory",
    PROSPECTOR_VERSION: version,
  };
  return `if (location.protocol === "views:" && location.host === ${JSON.stringify(VIEW_HOST)}) {
  Object.assign(window, ${JSON.stringify(settings)});
  // How the page answers a close request. Electrobun's bridge is looked up when it is used.
  window.PROSPECTOR_CLOSE_HOST = {
    answer: (answer) => window.__electrobunSendToHost({ prospectorClose: answer }),
  };
}`;
}
