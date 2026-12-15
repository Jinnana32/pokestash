import type { Box, GrayImage, RgbaImage } from "../types/deckRecognition";
import { clampBox, sampleRgb } from "../utils/imageGeometry";

/**
 * Deterministic digit reader for quantity badges too small for Tesseract
 * (on a typical poster the digit is ~4x6 px). Each badge's digit is isolated
 * as a brightness pattern, normalised to its bounding box and compared with
 * locally rendered bold sans-serif digit templates by normalised
 * cross-correlation.
 */

export const DIGIT_W = 8;
export const DIGIT_H = 10;
const SAMPLE = 32;

/** Renders one digit, light on dark, at roughly `size` px tall. */
export type DigitRenderer = (digit: string, size: number) => Promise<GrayImage> | GrayImage;

export type DigitPattern = { data: Float32Array; aspect: number };

export type DigitTemplates = Map<string, DigitPattern[]>;

export type DigitRead = {
  text: string;
  /** Correlation of the best template, -1..1. */
  score: number;
  /** Best minus best score of a different digit. */
  margin: number;
};

function patternFromMap(map: Float32Array, width: number, height: number): DigitPattern | null {
  let max = 0;
  for (const v of map) if (v > max) max = v;
  if (max <= 0) return null;
  const cut = max * 0.35;
  let x0 = width;
  let x1 = -1;
  let y0 = height;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (map[y * width + x] >= cut) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  // Scale by height into a fixed cell, keeping the aspect ratio, centred horizontally.
  const scale = DIGIT_H / bh;
  const outW = Math.min(DIGIT_W, Math.max(1, bw * scale));
  const offset = (DIGIT_W - outW) / 2;
  const data = new Float32Array(DIGIT_W * DIGIT_H);
  for (let oy = 0; oy < DIGIT_H; oy++) {
    for (let ox = 0; ox < DIGIT_W; ox++) {
      const lx = ox - offset;
      if (lx < 0 || lx >= outW) continue;
      // Average the source pixels that fall inside this output cell.
      const sx0 = x0 + (lx / outW) * bw;
      const sx1 = x0 + ((lx + 1) / outW) * bw;
      const sy0 = y0 + (oy / DIGIT_H) * bh;
      const sy1 = y0 + ((oy + 1) / DIGIT_H) * bh;
      let sum = 0;
      let n = 0;
      for (let sy = Math.floor(sy0); sy < Math.ceil(sy1); sy++) {
        for (let sx = Math.floor(sx0); sx < Math.ceil(sx1); sx++) {
          sum += map[Math.min(height - 1, sy) * width + Math.min(width - 1, sx)];
          n++;
        }
      }
      data[oy * DIGIT_W + ox] = n ? sum / n / max : 0;
    }
  }
  return { data, aspect: bw / bh };
}

function ncc(a: Float32Array, b: Float32Array) {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= a.length;
  mb /= b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/**
 * Brightness map of the digit inside a red badge: pixels between the first and
 * last red pixel of each row, minus the badge's red background level.
 */
export function badgeDigitPattern(img: RgbaImage, badgeBox: Box): DigitPattern | null {
  const box = clampBox(badgeBox, img.width, img.height);
  const rgb = sampleRgb(img, box, SAMPLE, SAMPLE);
  const n = SAMPLE * SAMPLE;
  const lum = new Float32Array(n);
  const red = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    red[i] = r > 100 && r - Math.max(g, b) > 60 ? 1 : 0;
  }
  const map = new Float32Array(n);
  const background: number[] = [];
  const insideIdx: number[] = [];
  for (let y = 0; y < SAMPLE; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < SAMPLE; x++) {
      if (red[y * SAMPLE + x]) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0 || last - first < SAMPLE * 0.3) continue;
    // Stay clear of the anti-aliased hexagon edge, where card background bleeds in.
    const inset = Math.ceil(SAMPLE * 0.08);
    for (let x = first + inset; x <= last - inset; x++) {
      const i = y * SAMPLE + x;
      insideIdx.push(i);
      if (red[i]) background.push(lum[i]);
    }
  }
  if (insideIdx.length < n * 0.15 || background.length < 10) return null;
  background.sort((a, b) => a - b);
  const bg = background[Math.floor(background.length * 0.75)];
  for (const i of insideIdx) map[i] = Math.max(0, lum[i] - bg);
  return patternFromMap(keepCentralComponent(map, SAMPLE, SAMPLE), SAMPLE, SAMPLE);
}

/** Zeroes every bright region except the one nearest the badge centre (the digit). */
function keepCentralComponent(map: Float32Array, width: number, height: number): Float32Array {
  let max = 0;
  for (const v of map) if (v > max) max = v;
  if (max <= 0) return map;
  const cut = max * 0.3;
  const labels = new Int32Array(width * height);
  const stack: number[] = [];
  let best = 0;
  let bestScore = -Infinity;
  let label = 0;
  for (let start = 0; start < map.length; start++) {
    if (map[start] < cut || labels[start]) continue;
    label++;
    labels[start] = label;
    stack.push(start);
    let mass = 0;
    let sx = 0;
    let sy = 0;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width;
      const y = (p - x) / width;
      mass += map[p];
      sx += x * map[p];
      sy += y * map[p];
      for (const q of [p - 1, p + 1, p - width, p + width, p - width - 1, p - width + 1, p + width - 1, p + width + 1]) {
        if (q < 0 || q >= map.length || labels[q] || map[q] < cut) continue;
        if (Math.abs((q % width) - x) > 1) continue;
        labels[q] = label;
        stack.push(q);
      }
    }
    const dist = Math.hypot(sx / mass - width / 2, sy / mass - height / 2) / width;
    const score = mass / max - dist * 40;
    if (score > bestScore) {
      bestScore = score;
      best = label;
    }
  }
  const out = new Float32Array(map.length);
  for (let i = 0; i < map.length; i++) {
    if (labels[i] === best || (map[i] > 0 && map[i] < cut && nearLabel(labels, i, width, best))) out[i] = map[i];
  }
  return out;
}

function nearLabel(labels: Int32Array, i: number, width: number, label: number) {
  const x = i % width;
  for (const d of [-1, 1, -width, width]) {
    const j = i + d;
    if (j < 0 || j >= labels.length || Math.abs((j % width) - x) > 1) continue;
    if (labels[j] === label) return true;
  }
  return false;
}

export async function buildDigitTemplates(render: DigitRenderer): Promise<DigitTemplates> {
  const templates: DigitTemplates = new Map();
  for (const digit of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]) {
    const variants: DigitPattern[] = [];
    for (const size of [48, 12, 8]) {
      const gray = await render(digit, size);
      const map = new Float32Array(gray.width * gray.height);
      for (let i = 0; i < map.length; i++) map[i] = gray.data[i];
      const pattern = patternFromMap(map, gray.width, gray.height);
      if (pattern) variants.push(pattern);
    }
    templates.set(digit, variants);
  }
  return templates;
}

function scoreDigits(pattern: DigitPattern, templates: DigitTemplates) {
  const scores = new Map<string, number>();
  for (const [digit, variants] of templates) {
    let best = -1;
    for (const t of variants) {
      // Aspect ratio is a strong cue at tiny sizes ("1" is narrow).
      const aspectPenalty = Math.min(0.3, Math.abs(Math.log(pattern.aspect / t.aspect)) * 0.25);
      best = Math.max(best, ncc(pattern.data, t.data) - aspectPenalty);
    }
    scores.set(digit, best);
  }
  return scores;
}

function pick(scores: Map<string, number>): DigitRead {
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [text, score] = ranked[0];
  return { text, score, margin: score - (ranked[1]?.[1] ?? -1) };
}

/**
 * Reads every badge on a poster. Badges whose digit patterns are nearly
 * identical (same font, same digit) pool their template scores, which makes
 * a single blurry badge follow its clearer twins.
 */
export function readBadgeDigits(patterns: (DigitPattern | null)[], templates: DigitTemplates): (DigitRead | null)[] {
  const scores = patterns.map((p) => (p ? scoreDigits(p, templates) : null));
  return patterns.map((p, i) => {
    if (!p || !scores[i]) return null;
    const pooled = new Map(scores[i]);
    let twins = 0;
    patterns.forEach((q, j) => {
      if (j === i || !q || !scores[j]) return;
      if (ncc(p.data, q.data) < 0.92 || Math.abs(Math.log(p.aspect / q.aspect)) > 0.15) return;
      twins++;
      for (const [digit, s] of scores[j]!) pooled.set(digit, pooled.get(digit)! + s);
    });
    const read = pick(pooled);
    const own = scores[i]!.get(read.text)!;
    return { text: read.text, score: own, margin: read.margin / (twins + 1) };
  });
}

/** Browser renderer: bold sans-serif drawn on an OffscreenCanvas. */
export function renderDigitInBrowser(digit: string, size: number): GrayImage {
  const w = Math.ceil(size * 1.2);
  const h = Math.ceil(size * 1.5);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff";
  ctx.font = `700 ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(digit, w / 2, h / 2);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = data[i * 4];
  return { data: gray, width: w, height: h };
}
