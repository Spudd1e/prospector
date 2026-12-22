// Electrobun 2.0.8 puts the Linux icon in Resources/ but looks for it at Resources/appIcon.png
// relative to the folder the app runs in, bin/, so its window gets none. This puts a copy there.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

/** `mainDir` is where the main process is bundled: Resources/app/bun. */
export function placeLinuxIcon(mainDir: string, cwd: string) {
  const bin = path.resolve(mainDir, "../../../bin");
  const icon = path.resolve(mainDir, "../../appIcon.png");
  // Only into the app's own folder, whatever the app was started from.
  if (path.resolve(cwd) !== bin || !existsSync(icon)) return;
  try {
    mkdirSync(path.join(bin, "Resources"), { recursive: true });
    copyFileSync(icon, path.join(bin, "Resources/appIcon.png"));
  } catch (error) {
    console.error("The window icon could not be set up:", error);
  }
}
