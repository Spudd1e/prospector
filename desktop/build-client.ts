// Bundles the web client into `desktop/.client`, which the app carries as `views://main`, and records
// which build this is in `desktop/.build-info.json`.
import path from "node:path";

import { version } from "../package.json";
import { buildClient } from "../scripts/build-client";

await buildClient(["src/client/index.html"], path.join(import.meta.dir, ".client"), "none"); // installers are published, so they carry no source maps (PRSP-206)

const git = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: import.meta.dir });
const commit = git.success ? git.stdout.toString().slice(0, 7) : "unknown";
await Bun.write(path.join(import.meta.dir, ".build-info.json"), JSON.stringify({ version, commit }));
