import { version } from "../package.json";

export default {
  app: {
    name: "Prospector",
    // With the release channel, names the userData folder: changing either loses sight of the data.
    identifier: "io.github.spudd1e.prospector",
    version,
  },
  build: {
    mainProcess: "bun",
    // Generated from icons/icon.svg by tools/icons.ts.
    mac: { icons: "icons/icon.iconset" },
    win: { icon: "icons/icon.ico" },
    linux: { icon: "icons/icon.png" },
    bun: { entrypoint: "main.ts" },
    copy: {
      ".client": "views/main",
      // Written by `build-client.ts`; the main process reads it beside itself.
      ".build-info.json": "bun/build-info.json",
      // Beside the bundled main process, where `migrate.ts` looks.
      "../src/server/db/drivers/sqlite/migrations": "bun/migrations",
    },
  },
};
