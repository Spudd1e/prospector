import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import config from "./electrobun.config";

const file = (name: string) => readFileSync(path.join(import.meta.dir, name));
// Width and height from a PNG's header.
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("each platform is given an icon of the size it needs", () => {
  // Larger and GTK gives the window no icon at all.
  expect(size(file(config.build.linux.icon))).toEqual([256, 256]);

  const ico = file(config.build.win.icon);
  expect(ico.readUInt16LE(4)).toBe(4);

  const iconset = config.build.mac.icons;
  expect(size(file(`${iconset}/icon_16x16.png`))).toEqual([16, 16]);
  expect(size(file(`${iconset}/icon_512x512@2x.png`))).toEqual([1024, 1024]);
});

test("the browser tab icon is the same artwork", () => {
  expect(file("../src/client/logo.svg").toString()).toBe(file("icons/icon.svg").toString());
});
