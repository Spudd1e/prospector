import { expect, test } from "bun:test";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Builds a copy of the client, so the repo's dist/ is left alone.
test("the build includes BUN_PUBLIC_API_URL", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "prospector-build-"));
  try {
    for (const entry of ["src", "tsconfig.json", "package.json"]) {
      await cp(path.join(import.meta.dir, entry), path.join(dir, entry), { recursive: true });
    }
    await symlink(path.join(import.meta.dir, "node_modules"), path.join(dir, "node_modules"));

    const build = Bun.spawnSync([process.execPath, path.join(import.meta.dir, "build.ts")], {
      cwd: dir,
      env: { ...process.env, BUN_PUBLIC_API_URL: "http://api.build.test" },
    });
    expect(build.exitCode).toBe(0);

    const chunks = [...new Bun.Glob("dist/**/*.js").scanSync(dir)];
    const code = await Promise.all(chunks.map((chunk) => Bun.file(path.join(dir, chunk)).text()));
    expect(code.join("")).toContain("http://api.build.test");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 60_000);
