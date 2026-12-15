import type { RgbaImage } from "../types/deckRecognition";
import { CARD_SIZE, cropRgba, fullBox } from "../utils/imageGeometry";

/* eslint-disable @typescript-eslint/no-explicit-any -- OpenCV.js ships without types */
export type OpenCv = any;

export const OPENCV_URL = "/vendor/opencv/opencv.js";

let loading: Promise<OpenCv> | null = null;

async function ready(cv: OpenCv): Promise<OpenCv> {
  if (cv && typeof cv.then === "function") cv = await cv;
  if (cv?.Mat) return cv;
  await new Promise<void>((resolve) => {
    cv.onRuntimeInitialized = () => resolve();
  });
  return cv;
}

/**
 * Loads the self-hosted OpenCV.js build once, on first use. Runs the UMD
 * bundle with a CommonJS-style `module` so it works inside a module worker.
 */
export function loadOpenCv(url = OPENCV_URL): Promise<OpenCv> {
  loading ??= (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OpenCV.js unavailable (${res.status})`);
    const source = await res.text();
    const mod: { exports: OpenCv } = { exports: {} };
    new Function("module", "exports", source)(mod, mod.exports);
    return ready(mod.exports);
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Use an already-loaded OpenCV (e.g. the npm build in Node tests). */
export async function initOpenCv(cv: OpenCv): Promise<OpenCv> {
  return ready(cv);
}

function toGrayMat(cv: OpenCv, img: RgbaImage) {
  const normalized =
    img.width === CARD_SIZE.w && img.height === CARD_SIZE.h
      ? img
      : cropRgba(img, fullBox(img), CARD_SIZE.w, CARD_SIZE.h);
  const rgba = cv.matFromArray(normalized.height, normalized.width, cv.CV_8UC4, Array.from(normalized.data));
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  rgba.delete();
  return gray;
}

/**
 * ORB keypoints + ratio-tested Hamming matches + RANSAC homography. Returns
 * the number of geometrically consistent matches between a detected card and
 * a reference card (both normalised to the reference card size).
 */
export function orbInliers(cv: OpenCv, query: RgbaImage, reference: RgbaImage): number {
  const a = toGrayMat(cv, query);
  const b = toGrayMat(cv, reference);
  const orb = new cv.ORB(600);
  const kpA = new cv.KeyPointVector();
  const kpB = new cv.KeyPointVector();
  const desA = new cv.Mat();
  const desB = new cv.Mat();
  const noMask = new cv.Mat();
  const matcher = new cv.BFMatcher(cv.NORM_HAMMING, false);
  const knn = new cv.DMatchVectorVector();
  const cleanup = [a, b, orb, kpA, kpB, desA, desB, noMask, matcher, knn];
  try {
    orb.detectAndCompute(a, noMask, kpA, desA);
    orb.detectAndCompute(b, noMask, kpB, desB);
    if (desA.rows < 8 || desB.rows < 8) return 0;
    matcher.knnMatch(desA, desB, knn, 2);
    const src: number[] = [];
    const dst: number[] = [];
    for (let i = 0; i < knn.size(); i++) {
      const pair = knn.get(i);
      if (pair.size() < 2) continue;
      const m = pair.get(0);
      const n = pair.get(1);
      if (m.distance < 0.8 * n.distance) {
        const pa = kpA.get(m.queryIdx).pt;
        const pb = kpB.get(m.trainIdx).pt;
        src.push(pa.x, pa.y);
        dst.push(pb.x, pb.y);
      }
    }
    const good = src.length / 2;
    if (good < 6) return 0;
    const srcMat = cv.matFromArray(good, 1, cv.CV_32FC2, src);
    const dstMat = cv.matFromArray(good, 1, cv.CV_32FC2, dst);
    const mask = new cv.Mat();
    cleanup.push(srcMat, dstMat, mask);
    const h = cv.findHomography(srcMat, dstMat, cv.RANSAC, 5.0, mask);
    cleanup.push(h);
    if (h.empty()) return 0;
    let inliers = 0;
    for (let i = 0; i < mask.rows; i++) inliers += mask.data[i] ? 1 : 0;
    return inliers;
  } finally {
    for (const m of cleanup) m.delete?.();
  }
}
