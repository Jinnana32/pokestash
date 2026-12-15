import type { DigitRead } from "./digitTemplates";

/** Tesseract confidence (0–100) below which a read quantity is flagged for review. */
export const QUANTITY_MIN_CONFIDENCE = 55;
/** Template correlation and margin a digit read needs to be trusted without review. */
export const DIGIT_MIN_SCORE = 0.7;
export const DIGIT_MIN_MARGIN = 0.1;
export const MAX_COPIES = 4;
export const MAX_BASIC_ENERGY = 59;

export type QuantitySource = "template" | "ocr";

export type QuantityRead = {
  quantity: number | null;
  raw: string | null;
  /** 0–100: template correlation x100, or Tesseract's confidence. */
  confidence: number | null;
  source: QuantitySource | null;
  problem: string | null;
};

export function isBasicEnergy(name: string, supertype?: string | null) {
  return (
    (!supertype || /energy/i.test(supertype)) &&
    /^(basic\s+)?(grass|fire|water|lightning|psychic|fighting|darkness|metal|fairy)\s+energy$/i.test(name.trim())
  );
}

export function maxCopiesFor(name: string | null, supertype?: string | null) {
  return name && isBasicEnergy(name, supertype) ? MAX_BASIC_ENERGY : MAX_COPIES;
}

/**
 * Turns a read into a quantity. Never defaults: anything unreadable,
 * low-confidence or out of range keeps the reason in `problem`, and invalid
 * values come back as `quantity: null`.
 */
export function parseQuantity(
  text: string | null,
  confidence: number | null,
  maxCopies = MAX_BASIC_ENERGY,
  source: QuantitySource | null = "ocr",
  minConfidence = QUANTITY_MIN_CONFIDENCE,
): QuantityRead {
  const raw = text?.trim() ?? null;
  if (raw === null) {
    return { quantity: null, raw, confidence, source: null, problem: "No quantity badge found." };
  }
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return { quantity: null, raw, confidence, source, problem: "The badge couldn't be read." };
  const value = Number(digits);
  if (value < 1 || value > maxCopies) {
    return { quantity: null, raw, confidence, source, problem: `Read "${digits}", which isn't a valid quantity.` };
  }
  if (confidence !== null && confidence < minConfidence) {
    return { quantity: value, raw, confidence, source, problem: `Read "${digits}" with low confidence.` };
  }
  return { quantity: value, raw, confidence, source, problem: null };
}

/** Quantity from the digit-template reader; weak or ambiguous reads are flagged. */
export function quantityFromDigit(read: DigitRead | null, maxCopies = MAX_BASIC_ENERGY): QuantityRead {
  if (!read) return parseQuantity(null, null, maxCopies, null);
  const confident = read.score >= DIGIT_MIN_SCORE && read.margin >= DIGIT_MIN_MARGIN;
  const result = parseQuantity(read.text, Math.round(read.score * 100), maxCopies, "template", 0);
  if (!confident && result.quantity !== null) {
    return { ...result, problem: `Read "${read.text}", but the badge is blurry. Please check.` };
  }
  return result;
}
