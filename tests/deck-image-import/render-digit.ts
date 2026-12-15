import sharp from "sharp";

import type { GrayImage } from "../../src/features/deck-image-import/types/deckRecognition";

/** Node equivalent of renderDigitInBrowser, via an SVG rasterised by sharp. */
export async function renderDigitInNode(digit: string, size: number): Promise<GrayImage> {
  const w = Math.ceil(size * 1.2);
  const h = Math.ceil(size * 1.5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><text x="50%" y="50%" fill="#fff" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${size}" text-anchor="middle" dominant-baseline="central">${digit}</text></svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
}
