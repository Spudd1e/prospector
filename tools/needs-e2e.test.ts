import { expect, test } from "bun:test";
import { resolve } from "node:path";

const script = resolve(import.meta.dir, "needs-e2e.sh");

function needsE2e(files: string[]): string {
  const run = Bun.spawnSync(["bash", script], { stdin: new TextEncoder().encode(files.join("\n")) });
  expect(run.exitCode).toBe(0);
  return run.stdout.toString().trim();
}

test("skips e2e when every file is on the allowlist", () => {
  expect(
    needsE2e([
      "docs/architecture.md",
      "tools/seed.ts",
      "README.md",
      "src/server/foo.test.ts",
      "src/server/db/drivers/sqlite/frozen-migrations.sha256",
      ".gitattributes",
      "LICENSE",
    ]),
  ).toBe("false");
});

test("runs e2e for a mix of allowlisted and other files", () => {
  expect(needsE2e(["docs/product.md", "src/client/app.tsx"])).toBe("true");
});

test("runs e2e for scripts/, e2e/ and config files", () => {
  expect(needsE2e(["scripts/e2e.sh"])).toBe("true");
  expect(needsE2e(["scripts/build-client.ts"])).toBe("true");
  expect(needsE2e(["e2e/search.e2e.ts"])).toBe("true");
  expect(needsE2e(["package.json"])).toBe("true");
  expect(needsE2e([".github/workflows/ci.yml"])).toBe("true");
  expect(needsE2e(["bun.lock"])).toBe("true");
});

test("runs e2e when an allowlist entry only matches as a substring", () => {
  for (const file of [
    "src/docs/foo.ts",
    "src/.gitattributes",
    "src/LICENSE",
    "src/foo.test.ts.snap",
    "src/foo.test.tsx",
    '"docs/\\303\\251.md"',
  ]) {
    expect(needsE2e([file])).toBe("true");
  }
});

test("runs e2e for an empty list", () => {
  expect(needsE2e([])).toBe("true");
});
