import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { placeLinuxIcon } from "./linuxIcon";

let app = "";
afterEach(() => rmSync(app, { recursive: true, force: true }));

// The parts of a built app the helper touches.
function build() {
  app = mkdtempSync(path.join(tmpdir(), "prospector-icon-"));
  const main = path.join(app, "Resources/app/bun");
  const bin = path.join(app, "bin");
  mkdirSync(main, { recursive: true });
  mkdirSync(bin);
  writeFileSync(path.join(app, "Resources/appIcon.png"), "icon");
  return { main, bin, placed: path.join(bin, "Resources/appIcon.png") };
}

test("copies the icon to where the window looks for it", () => {
  const { main, bin, placed } = build();

  placeLinuxIcon(main, bin);

  expect(readFileSync(placed, "utf8")).toBe("icon");
});

test("writes nothing when run from anywhere else", () => {
  const { main, placed } = build();

  placeLinuxIcon(main, app);

  expect(existsSync(placed)).toBe(false);
  expect(existsSync(path.join(app, "Resources/Resources"))).toBe(false);
});
