import { createWorker, PSM, type Worker } from "tesseract.js";

import type { GrayImage } from "../types/deckRecognition";

export type OcrResult = { text: string; confidence: number };

/** Encodes a grayscale image to something Tesseract can read (Blob in browsers, Buffer in Node). */
export type GrayEncoder = (gray: GrayImage) => Promise<Blob | Uint8Array>;

export async function encodeGrayInBrowser(gray: GrayImage): Promise<Blob> {
  const canvas = new OffscreenCanvas(gray.width, gray.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const image = ctx.createImageData(gray.width, gray.height);
  for (let i = 0; i < gray.data.length; i++) {
    const v = gray.data[i];
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v;
    image.data[i * 4 + 2] = v;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.convertToBlob({ type: "image/png" });
}

/**
 * Local OCR with Tesseract.js (runs in its own worker; only the English model
 * file is downloaded, no image data leaves the device). Create once per
 * recognition run and `terminate()` when done or cancelled.
 */
export class CardOcr {
  private worker: Worker | null = null;
  private mode: "digits" | "name" | null = null;

  constructor(private encode: GrayEncoder = encodeGrayInBrowser) {}

  private async ensure() {
    if (!this.worker) this.worker = await createWorker("eng");
    return this.worker;
  }

  private async setMode(mode: "digits" | "name") {
    const worker = await this.ensure();
    if (this.mode === mode) return worker;
    await worker.setParameters(
      mode === "digits"
        ? {
            tessedit_pageseg_mode: PSM.SINGLE_WORD,
            tessedit_char_whitelist: "0123456789",
            user_defined_dpi: "300",
          }
        : {
            tessedit_pageseg_mode: PSM.SINGLE_LINE,
            user_defined_dpi: "300",
            tessedit_char_whitelist:
              "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzéÉ'’-. :",
          },
    );
    this.mode = mode;
    return worker;
  }

  async readDigits(gray: GrayImage): Promise<OcrResult> {
    const worker = await this.setMode("digits");
    const { data } = await worker.recognize(await this.encode(gray) as never);
    return { text: data.text.trim(), confidence: data.confidence };
  }

  async readName(gray: GrayImage): Promise<OcrResult> {
    const worker = await this.setMode("name");
    const { data } = await worker.recognize(await this.encode(gray) as never);
    return { text: data.text.replace(/\s+/g, " ").trim(), confidence: data.confidence };
  }

  async terminate() {
    const worker = this.worker;
    this.worker = null;
    this.mode = null;
    if (worker) await worker.terminate();
  }
}
