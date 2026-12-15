import type { Box, CardHashes, GrayImage, RgbaImage } from "../types/deckRecognition";
import { ART_REGION, fullBox, sampleGray, sampleRgb, subBox } from "../utils/imageGeometry";

/** Bump when the hashing algorithm or regions change; the index rebuild skips matching versions. */
export const HASH_VERSION = 1;

const DCT_SIZE = 32;
const DCT_KEEP = 8;

let cosTable: Float64Array | null = null;
function cosines() {
  if (cosTable) return cosTable;
  cosTable = new Float64Array(DCT_SIZE * DCT_SIZE);
  for (let u = 0; u < DCT_SIZE; u++) {
    for (let x = 0; x < DCT_SIZE; x++) {
      cosTable[u * DCT_SIZE + x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * DCT_SIZE));
    }
  }
  return cosTable;
}

function bitsToHex(bits: boolean[]): string {
  let hex = "";
  for (let i = 0; i < bits.length; i += 4) {
    const nibble = (bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0);
    hex += nibble.toString(16);
  }
  return hex;
}

/** DCT perceptual hash of a 32x32 grayscale image: 64 bits as 16 hex chars. */
export function pHash(gray32: GrayImage): string {
  if (gray32.width !== DCT_SIZE || gray32.height !== DCT_SIZE) {
    throw new Error("pHash expects a 32x32 image");
  }
  const c = cosines();
  const px = gray32.data;
  // Separable 2D DCT, only the low-frequency 8x8 block is needed.
  const rows = new Float64Array(DCT_KEEP * DCT_SIZE);
  for (let u = 0; u < DCT_KEEP; u++) {
    for (let y = 0; y < DCT_SIZE; y++) {
      let sum = 0;
      for (let x = 0; x < DCT_SIZE; x++) sum += px[y * DCT_SIZE + x] * c[u * DCT_SIZE + x];
      rows[u * DCT_SIZE + y] = sum;
    }
  }
  const coeffs: number[] = [];
  for (let v = 0; v < DCT_KEEP; v++) {
    for (let u = 0; u < DCT_KEEP; u++) {
      let sum = 0;
      for (let y = 0; y < DCT_SIZE; y++) sum += rows[u * DCT_SIZE + y] * c[v * DCT_SIZE + y];
      coeffs.push(sum);
    }
  }
  const ac = coeffs.slice(1).sort((a, b) => a - b);
  const med = (ac[31] + ac[32]) / 2;
  return bitsToHex(coeffs.map((v) => v > med));
}

/** Difference hash of a 9x8 grayscale image: 64 bits as 16 hex chars. */
export function dHash(gray9x8: GrayImage): string {
  const bits: boolean[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits.push(gray9x8.data[y * 9 + x] > gray9x8.data[y * 9 + x + 1]);
    }
  }
  return bitsToHex(bits);
}

/** Splits a 16-char hex hash into two unsigned 32-bit halves. */
export function hexToWords(hex: string): [number, number] {
  return [parseInt(hex.slice(0, 8), 16) >>> 0, parseInt(hex.slice(8, 16), 16) >>> 0];
}

function popcount32(n: number) {
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function hammingWords(a0: number, a1: number, b0: number, b1: number) {
  return popcount32((a0 ^ b0) >>> 0) + popcount32((a1 ^ b1) >>> 0);
}

export function hamming(a: string, b: string) {
  const [a0, a1] = hexToWords(a);
  const [b0, b1] = hexToWords(b);
  return hammingWords(a0, a1, b0, b1);
}

function layoutHex(rgb: Float32Array): string {
  let hex = "";
  for (const v of rgb) hex += Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return hex;
}

export function layoutFromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * Hashes for one card. `cardBox` is the card's bounds inside `img` (defaults to
 * the whole image). The same function hashes reference images offline and poster
 * crops in the browser.
 */
export function computeCardHashes(img: RgbaImage, cardBox: Box = fullBox(img)): CardHashes {
  const art = subBox(cardBox, ART_REGION);
  const artColorRgb = sampleRgb(img, art, 1, 1);
  return {
    cardDhash: dHash(sampleGray(img, cardBox, 9, 8)),
    artPhash: pHash(sampleGray(img, art, DCT_SIZE, DCT_SIZE)),
    artDhash: dHash(sampleGray(img, art, 9, 8)),
    artColor: [Math.round(artColorRgb[0]), Math.round(artColorRgb[1]), Math.round(artColorRgb[2])],
    artLayout: layoutHex(sampleRgb(img, art, 4, 4)),
  };
}
