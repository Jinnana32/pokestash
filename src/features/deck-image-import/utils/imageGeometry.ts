import type { Box, GrayImage, RelativeBox, RgbaImage } from "../types/deckRecognition";

/** Width / height of a standard Pokémon card (63 x 88 mm). */
export const CARD_ASPECT = 63 / 88;

/** Size reference card images are normalised to before hashing. */
export const CARD_SIZE = { w: 245, h: 342 } as const;

/** Artwork window, as fractions of the card. Covers the art on Pokémon and Trainer frames. */
export const ART_REGION: RelativeBox = { x: 0.08, y: 0.11, w: 0.84, h: 0.41 };

/** Name bar at the top of the card. */
export const NAME_REGION: RelativeBox = { x: 0.06, y: 0.03, w: 0.7, h: 0.08 };

export function subBox(parent: Box, rel: RelativeBox): Box {
  return {
    x: parent.x + parent.w * rel.x,
    y: parent.y + parent.h * rel.y,
    w: parent.w * rel.w,
    h: parent.h * rel.h,
  };
}

export function scaleBox(box: Box, factor: number): Box {
  return { x: box.x * factor, y: box.y * factor, w: box.w * factor, h: box.h * factor };
}

export function clampBox(box: Box, width: number, height: number): Box {
  const x = Math.max(0, Math.min(box.x, width - 1));
  const y = Math.max(0, Math.min(box.y, height - 1));
  return {
    x,
    y,
    w: Math.max(1, Math.min(box.w, width - x)),
    h: Math.max(1, Math.min(box.h, height - y)),
  };
}

export function roundBox(box: Box): Box {
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    w: Math.round(box.w),
    h: Math.round(box.h),
  };
}

export function boxCenter(box: Box) {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/** Largest centered rectangle with Pokémon card aspect ratio inside the image. */
export function inscribedCenterCardBox(
  width: number,
  height: number,
  inset = 0.92,
): Box {
  let w = width * inset;
  let h = w / CARD_ASPECT;
  if (h > height * inset) {
    h = height * inset;
    w = h * CARD_ASPECT;
  }
  return {
    x: (width - w) / 2,
    y: (height - h) / 2,
    w,
    h,
  };
}

function bilinear(img: RgbaImage, x: number, y: number, channel: number) {
  const { width, height, data } = img;
  const fx = Math.min(Math.max(x - 0.5, 0), width - 1);
  const fy = Math.min(Math.max(y - 0.5, 0), height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const ax = fx - x0;
  const ay = fy - y0;
  const i00 = (y0 * width + x0) * 4 + channel;
  const i10 = (y0 * width + x1) * 4 + channel;
  const i01 = (y1 * width + x0) * 4 + channel;
  const i11 = (y1 * width + x1) * 4 + channel;
  const top = data[i00] * (1 - ax) + data[i10] * ax;
  const bottom = data[i01] * (1 - ax) + data[i11] * ax;
  return top * (1 - ay) + bottom * ay;
}

/**
 * Resamples `box` of `img` to `outW` x `outH` RGB values by supersampling
 * bilinear taps. Works for both up- and down-scaling and is deterministic in
 * the browser and in Node, so reference and query hashes are comparable.
 */
export function sampleRgb(img: RgbaImage, box: Box, outW: number, outH: number): Float32Array {
  const out = new Float32Array(outW * outH * 3);
  const sx = box.w / outW;
  const sy = box.h / outH;
  const taps = Math.max(1, Math.min(6, Math.ceil(Math.max(sx, sy))));
  const norm = 1 / (taps * taps);
  for (let oy = 0; oy < outH; oy++) {
    for (let ox = 0; ox < outW; ox++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ty = 0; ty < taps; ty++) {
        const y = box.y + (oy + (ty + 0.5) / taps) * sy;
        for (let tx = 0; tx < taps; tx++) {
          const x = box.x + (ox + (tx + 0.5) / taps) * sx;
          r += bilinear(img, x, y, 0);
          g += bilinear(img, x, y, 1);
          b += bilinear(img, x, y, 2);
        }
      }
      const o = (oy * outW + ox) * 3;
      out[o] = r * norm;
      out[o + 1] = g * norm;
      out[o + 2] = b * norm;
    }
  }
  return out;
}

export function rgbToGray(rgb: Float32Array, width: number, height: number): GrayImage {
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    data[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  }
  return { data, width, height };
}

export function sampleGray(img: RgbaImage, box: Box, outW: number, outH: number): GrayImage {
  return rgbToGray(sampleRgb(img, box, outW, outH), outW, outH);
}

/** Crops `box` into a new RGBA image at `outW` x `outH`. */
export function cropRgba(img: RgbaImage, box: Box, outW: number, outH: number): RgbaImage {
  const rgb = sampleRgb(img, box, outW, outH);
  const data = new Uint8ClampedArray(outW * outH * 4);
  for (let i = 0; i < outW * outH; i++) {
    data[i * 4] = rgb[i * 3];
    data[i * 4 + 1] = rgb[i * 3 + 1];
    data[i * 4 + 2] = rgb[i * 3 + 2];
    data[i * 4 + 3] = 255;
  }
  return { data, width: outW, height: outH };
}

export function fullBox(img: { width: number; height: number }): Box {
  return { x: 0, y: 0, w: img.width, h: img.height };
}

export function median(values: number[]): number {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
