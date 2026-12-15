/**
 * Copies the OpenCV.js build into public/vendor so the recognition worker can
 * lazy-load it from our own origin (only when an ambiguous match needs ORB).
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const source = join(process.cwd(), "node_modules/@techstark/opencv-js/dist/opencv.js");
const targetDir = join(process.cwd(), "public/vendor/opencv");

if (!existsSync(source)) {
  console.warn("copy-opencv: @techstark/opencv-js not installed, skipping");
  process.exit(0);
}
mkdirSync(targetDir, { recursive: true });
copyFileSync(source, join(targetDir, "opencv.js"));
console.log("copy-opencv: public/vendor/opencv/opencv.js ready");
