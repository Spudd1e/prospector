// Renders desktop/icons/icon.svg into each platform's icon format and the browser tab icon.
// Usage: bun tools/icons.ts (needs Playwright's Chromium). Commit what it writes.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.join(import.meta.dir, "..");
const icons = path.join(root, "desktop/icons");
const source = path.join(icons, "icon.svg");

const browser = await chromium.launch();
const page = await browser.newPage();
const url = `data:image/svg+xml;base64,${readFileSync(source).toString("base64")}`;

async function png(size: number): Promise<Buffer> {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><img src="${url}" width="${size}" height="${size}">`);
  return page.screenshot({ omitBackground: true });
}

// An .ico holding PNGs, which Windows reads since Vista: a header, one entry each, then the images.
async function ico(sizes: number[]): Promise<Buffer> {
  const images = [];
  for (const size of sizes) images.push({ size, data: await png(size) });
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    // 0 stands for 256.
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

// Linux. No larger: GTK silently drops a window icon of 512px, leaving the window with none.
writeFileSync(path.join(icons, "icon.png"), await png(256));
// Windows.
writeFileSync(path.join(icons, "icon.ico"), await ico([16, 32, 48, 256]));
// macOS: iconutil turns this folder into an .icns, by these file names.
const iconset = path.join(icons, "icon.iconset");
mkdirSync(iconset, { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  writeFileSync(path.join(iconset, `icon_${size}x${size}.png`), await png(size));
  writeFileSync(path.join(iconset, `icon_${size}x${size}@2x.png`), await png(size * 2));
}
copyFileSync(source, path.join(root, "src/client/logo.svg"));

await browser.close();
