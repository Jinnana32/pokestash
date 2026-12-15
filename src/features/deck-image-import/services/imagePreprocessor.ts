import type { GrayImage, RgbaImage } from "../types/deckRecognition";

/** Long side of the single working copy used for detection, cropping and hashing. */
export const PROCESSING_LONG_SIDE = 2000;

export type PreparedImage = {
  image: RgbaImage;
  /** processing pixels per original pixel (≤ 1; images are never upscaled). */
  scale: number;
  originalWidth: number;
  originalHeight: number;
};

/**
 * Draws the uploaded bitmap once at processing size (browser / worker only).
 * Every later stage reuses this copy instead of touching the original again.
 */
export function prepareImage(bitmap: ImageBitmap): PreparedImage {
  const scale = Math.min(1, PROCESSING_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  return {
    image: { data, width, height },
    scale,
    originalWidth: bitmap.width,
    originalHeight: bitmap.height,
  };
}

export function toGray(img: RgbaImage): GrayImage {
  const data = new Uint8Array(img.width * img.height);
  for (let i = 0; i < data.length; i++) {
    const o = i * 4;
    data[i] = (img.data[o] * 77 + img.data[o + 1] * 150 + img.data[o + 2] * 29) >> 8;
  }
  return { data, width: img.width, height: img.height };
}

/** 3x3 box blur to suppress JPEG noise before edge detection. */
export function boxBlur(gray: GrayImage): GrayImage {
  const { width, height, data } = gray;
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          sum += data[yy * width + xx];
          n++;
        }
      }
      out[y * width + x] = sum / n;
    }
  }
  return { data: out, width, height };
}

/** Linear contrast stretch between the 2nd and 98th percentiles. */
export function contrastStretch(gray: GrayImage): GrayImage {
  const hist = new Uint32Array(256);
  for (const v of gray.data) hist[Math.round(v)]++;
  const total = gray.data.length;
  let lo = 0;
  let hi = 255;
  for (let acc = 0, i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * 0.02) {
      lo = i;
      break;
    }
  }
  for (let acc = 0, i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc >= total * 0.02) {
      hi = i;
      break;
    }
  }
  const range = Math.max(1, hi - lo);
  const out = new Uint8Array(total);
  for (let i = 0; i < total; i++) out[i] = Math.max(0, Math.min(255, ((gray.data[i] - lo) * 255) / range));
  return { data: out, width: gray.width, height: gray.height };
}

export type Gradients = { gx: Float32Array; gy: Float32Array; width: number; height: number };

/** Absolute Sobel responses: `gx` is strong on vertical edges, `gy` on horizontal ones. */
export function sobel(gray: GrayImage): Gradients {
  const { width, height, data } = gray;
  const gx = new Float32Array(width * height);
  const gy = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const tl = data[i - width - 1];
      const t = data[i - width];
      const tr = data[i - width + 1];
      const l = data[i - 1];
      const r = data[i + 1];
      const bl = data[i + width - 1];
      const b = data[i + width];
      const br = data[i + width + 1];
      gx[i] = Math.abs(tr + 2 * r + br - tl - 2 * l - bl);
      gy[i] = Math.abs(bl + 2 * b + br - tl - 2 * t - tr);
    }
  }
  return { gx, gy, width, height };
}
