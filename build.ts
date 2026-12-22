import path from "node:path";

import { buildClient } from "./scripts/build-client";

const outdir = path.join(process.cwd(), "dist");
const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];
const result = await buildClient(entrypoints, outdir);

for (const output of result.outputs) {
  console.log(
    ` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`,
  );
}
