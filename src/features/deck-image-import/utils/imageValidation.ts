export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_TYPES.join(",");
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_DIMENSION = 10_000;
export const MIN_DIMENSION = 200;

export type ImageErrorCode =
  | "unsupported_format"
  | "too_large"
  | "too_small"
  | "corrupted"
  | "no_grid"
  | "index_unavailable"
  | "processing_failed"
  | "ocr_failed";

export class ImageImportError extends Error {
  constructor(
    public code: ImageErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImageImportError";
  }
}

type Sniffed = "png" | "jpeg" | "webp" | null;

export function sniffImageType(bytes: Uint8Array): Sniffed {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

/** Checks type (by MIME and magic bytes) and size before decoding. */
export async function validateImageFile(file: File): Promise<void> {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    throw new ImageImportError("unsupported_format", "Use a PNG, JPG or WebP image.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ImageImportError(
      "too_large",
      `That image is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_FILE_BYTES / 1024 / 1024} MB.`,
    );
  }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!sniffImageType(head)) {
    throw new ImageImportError(
      "unsupported_format",
      "That file isn't a valid PNG, JPG or WebP image.",
    );
  }
}

/** Decodes the file; failures are reported as a corrupted image. */
export async function decodeImageFile(file: File): Promise<ImageBitmap> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageImportError("corrupted", "We couldn't read that image. It may be corrupted.");
  }
  if (bitmap.width > MAX_DIMENSION || bitmap.height > MAX_DIMENSION) {
    bitmap.close();
    throw new ImageImportError(
      "too_large",
      `That image is ${bitmap.width}×${bitmap.height}px. The limit is ${MAX_DIMENSION}px per side.`,
    );
  }
  if (Math.max(bitmap.width, bitmap.height) < MIN_DIMENSION) {
    bitmap.close();
    throw new ImageImportError("too_small", "That image is too small to read cards from.");
  }
  return bitmap;
}
