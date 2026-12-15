import { maxCopiesFor, type QuantityRead } from "../services/quantityExtractor";
import type {
  CardCandidate,
  MatchEvidence,
  RecognitionStatus,
  RecognizedCard,
} from "../types/deckRecognition";

/*
 * Thresholds on the combined visual distance (0 = identical, 1 = unrelated),
 * calibrated against the reference tournament poster at full size and
 * downscaled JPEG copies (tests/deck-image-import/recognition.test.ts): true
 * matches scored 0.05–0.21, the nearest differently-named card never below 0.22.
 */
/** Best distance at or below which a visual match can be accepted. */
export const MATCH_MAX_DISTANCE = 0.18;
/** Best distance above which nothing is suggested as a match. */
export const REVIEW_MAX_DISTANCE = 0.24;
/** Required lead over the closest candidate with a different name. */
export const MIN_NAME_GAP = 0.06;
/** ORB inliers needed to confirm a candidate, and its required lead over the runner-up. */
export const ORB_MIN_INLIERS = 12;
export const ORB_LEAD_RATIO = 1.5;
/** Tesseract confidence for a name read to count as evidence. */
export const NAME_OCR_MIN_CONFIDENCE = 60;

export function normalizeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = temp;
    }
  }
  return prev[b.length];
}

export function namesMatch(ocr: string, name: string) {
  const a = normalizeName(ocr);
  const b = normalizeName(name);
  if (!a || !b) return false;
  return levenshtein(a, b) <= Math.min(2, Math.floor(b.length / 4)) || b.startsWith(a) && a.length >= 5;
}

/** Closest candidate whose name differs from `name`. */
export function nextDifferentName(candidates: CardCandidate[], name: string) {
  const key = normalizeName(name);
  return candidates.find((c) => normalizeName(c.name) !== key) ?? null;
}

/** Whether ORB should be run: the visual ranking is close between different cards. */
export function needsOrb(candidates: CardCandidate[]) {
  const best = candidates[0];
  if (!best || best.distance > REVIEW_MAX_DISTANCE) return false;
  const other = nextDifferentName(candidates, best.name);
  return !!other && other.distance - best.distance < MIN_NAME_GAP;
}

type ScoreInput = {
  candidates: CardCandidate[];
  ocrName: string | null;
  ocrConfidence: number | null;
  quantity: QuantityRead;
  supertypeOf: (cardId: string) => string | null;
};

type Scored = Pick<
  RecognizedCard,
  "match" | "imageSimilarity" | "confidence" | "evidence" | "status" | "quantity" | "quantityConfidence" | "quantityRaw"
> & { quantityProblem: string | null };

/**
 * Turns the raw evidence for one detected card into a status. A card is only
 * "matched" when the visual distance is strong and something separates it
 * from every differently-named alternative: a clear distance gap, ORB
 * geometry, or a legible name. Everything else needs review.
 */
export function scoreCard({ candidates, ocrName, ocrConfidence, quantity, supertypeOf }: ScoreInput): Scored {
  const reasons: string[] = [];
  const nameUsable = !!ocrName && (ocrConfidence ?? 0) >= NAME_OCR_MIN_CONFIDENCE;
  const pool = nameUsable ? candidates.filter((c) => namesMatch(ocrName!, c.name)) : [];
  const best = (pool.length ? pool : candidates)[0] ?? null;

  const evidence: MatchEvidence = {
    bestDistance: best?.distance ?? null,
    gapToNextName: null,
    phashDistance: best?.phashDistance ?? null,
    orbInliers: best?.orbInliers ?? null,
    ocrAgrees: nameUsable && best ? namesMatch(ocrName!, best.name) : null,
    reasons,
  };

  let status: RecognitionStatus;
  let match: Scored["match"] = null;
  let confidence: Scored["confidence"] = "none";

  if (!best || best.distance > REVIEW_MAX_DISTANCE) {
    status = "unmatched";
    reasons.push(best ? "No reference card looked close enough." : "No candidates.");
  } else {
    const other = nextDifferentName(candidates, best.name);
    const gap = other ? other.distance - best.distance : 1;
    evidence.gapToNextName = Number(gap.toFixed(4));
    const orbConfirms =
      best.orbInliers !== undefined &&
      best.orbInliers >= ORB_MIN_INLIERS &&
      best.orbInliers >= ORB_LEAD_RATIO * (other?.orbInliers ?? 0);
    const clearGap = gap >= MIN_NAME_GAP;
    const strong = best.distance <= MATCH_MAX_DISTANCE;
    match = { cardId: best.cardId, name: best.name };

    if (strong && (clearGap || orbConfirms || evidence.ocrAgrees)) {
      status = "matched";
      confidence = clearGap && (orbConfirms || evidence.ocrAgrees || best.distance <= MATCH_MAX_DISTANCE * 0.8)
        ? "high"
        : "medium";
      if (clearGap) reasons.push("Artwork clearly closest to this card.");
      if (orbConfirms) reasons.push(`Feature matching confirmed (${best.orbInliers} matching points).`);
      if (evidence.ocrAgrees) reasons.push("The card name was read and agrees.");
    } else {
      status = "needs_review";
      confidence = strong ? "medium" : "low";
      if (!strong) reasons.push("Artwork is only a loose match.");
      if (!clearGap && other) reasons.push(`Looks similar to ${other.name}.`);
      if (nameUsable && evidence.ocrAgrees === false) reasons.push(`Name read as "${ocrName}".`);
    }
  }

  const maxCopies = maxCopiesFor(match?.name ?? null, match ? supertypeOf(match.cardId) : null);
  let qty = quantity.quantity;
  let quantityProblem = quantity.problem;
  if (qty !== null && qty > maxCopies) {
    quantityProblem = `Read ${qty}, but a deck can only run ${maxCopies} of this card.`;
    qty = null;
  }
  if (status === "matched" && (qty === null || quantityProblem)) status = "quantity_review";

  return {
    match,
    imageSimilarity: best ? Number((1 - best.distance).toFixed(3)) : null,
    confidence,
    evidence,
    status,
    quantity: qty,
    quantityConfidence: quantity.confidence,
    quantityRaw: quantity.raw,
    quantityProblem,
  };
}
