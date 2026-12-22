import tailwind from "bun-plugin-tailwind";
import { rm } from "node:fs/promises";

/** Bundles the web client's pages for production into `outdir`, which is emptied first. */
export async function buildClient(entrypoints: string[], outdir: string, sourcemap: "linked" | "none" = "linked") {
  await rm(outdir, { recursive: true, force: true });
  return Bun.build({
    entrypoints,
    outdir,
    plugins: [tailwind],
    minify: true,
    target: "browser",
    sourcemap,
    env: "BUN_PUBLIC_*",
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
  });
}
