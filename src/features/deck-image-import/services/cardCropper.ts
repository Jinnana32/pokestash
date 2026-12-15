import type { Box, GrayImage, RgbaImage } from "../types/deckRecognition";
import { NAME_REGION, clampBox, sampleRgb, subBox } from "../utils/imageGeometry";

/** Card crops shorter than this (processing pixels) have names too small to OCR. */
export const MIN_NAME_OCR_CARD_HEIGHT = 180;

const BADGE_OCR_HEIGHT = 64;
const NAME_OCR_HEIGHT = 48;
const OCR_MARGIN = 16;

function pad(gray: Uint8Array, width: number, height: number, margin: number): GrayImage {
  const w = width + margin * 2;
  const h = height + margin * 2;
  const out = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < height; y++) {
    out.set(gray.subarray(y * width, (y + 1) * width), (y + margin) * w + margin);
  }
  return { data: out, width: w, height: h };
}

/**
 * Badge crop for OCR: upscaled, with the light digit pixels turned black on a
 * white background (Tesseract reads dark-on-light best). Returns null for an
 * empty crop (no digit pixels at all).
 */
export function cropBadgeForOcr(img: RgbaImage, badgeBox: Box): GrayImage | null {
  const box = clampBox(
    { x: badgeBox.x - badgeBox.w * 0.05, y: badgeBox.y - badgeBox.h * 0.05, w: badgeBox.w * 1.1, h: badgeBox.h * 1.1 },
    img.width,
    img.height,
  );
  const outH = BADGE_OCR_HEIGHT;
  const outW = Math.max(8, Math.round((box.w / box.h) * outH));
  const rgb = sampleRgb(img, box, outW, outH);
  const n = outW * outH;
  const lum = new Float32Array(n);
  const red = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    red[i] = r > 110 && r - Math.max(g, b) > 50 ? 1 : 0;
  }

  // "Inside the badge" = between the first and last red pixel on each row, so
  // the light card background around the hexagon never counts as a digit.
  const inside = new Uint8Array(n);
  for (let y = 0; y < outH; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < outW; x++) {
      if (red[y * outW + x]) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0 || last - first < outW * 0.3) continue;
    for (let x = first; x <= last; x++) inside[y * outW + x] = 1;
  }

  const insideLum: number[] = [];
  for (let i = 0; i < n; i++) if (inside[i]) insideLum.push(lum[i]);
  if (insideLum.length < n * 0.2) return null;
  const threshold = otsu(insideLum);

  const ink = new Uint8Array(n).fill(255);
  let inkCount = 0;
  for (let i = 0; i < n; i++) {
    if (inside[i] && !red[i] && lum[i] > threshold) {
      ink[i] = 0;
      inkCount++;
    }
  }
  if (inkCount < n * 0.015) return null;
  return pad(ink, outW, outH, OCR_MARGIN);
}

/** Otsu's threshold for a set of 0–255 values. */
export function otsu(values: number[]): number {
  const hist = new Float64Array(256);
  for (const v of values) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
  const total = values.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    weightB += hist[t];
    if (!weightB) continue;
    const weightF = total - weightB;
    if (!weightF) break;
    sumB += t * hist[t];
    const meanB = sumB / weightB;
    const meanF = (sumAll - sumB) / weightF;
    const between = weightB * weightF * (meanB - meanF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/** Name bar, contrast-stretched and upscaled; null when the card is too small to read. */
export function cropNameStrip(img: RgbaImage, cardBox: Box): GrayImage | null {
  if (cardBox.h < MIN_NAME_OCR_CARD_HEIGHT) return null;
  const box = clampBox(subBox(cardBox, NAME_REGION), img.width, img.height);
  const outH = NAME_OCR_HEIGHT;
  const outW = Math.round((box.w / box.h) * outH);
  const rgb = sampleRgb(img, box, outW, outH);
  const gray = new Uint8Array(outW * outH);
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < gray.length; i++) {
    const v = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
    gray[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < gray.length; i++) gray[i] = ((gray[i] - lo) * 255) / range;
  return pad(gray, outW, outH, OCR_MARGIN / 2);
}
