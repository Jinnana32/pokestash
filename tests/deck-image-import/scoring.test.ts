import assert from "node:assert/strict";
import { test } from "node:test";

import { parseQuantity } from "../../src/features/deck-image-import/services/quantityExtractor";
import type { CardCandidate } from "../../src/features/deck-image-import/types/deckRecognition";
import {
  MATCH_MAX_DISTANCE,
  MIN_NAME_GAP,
  namesMatch,
  needsOrb,
  ORB_MIN_INLIERS,
  REVIEW_MAX_DISTANCE,
  scoreCard,
} from "../../src/features/deck-image-import/utils/recognitionScoring";

const qty = parseQuantity("3", 90, 4, "template", 0);
const supertypeOf = () => "Pokémon";

function cand(cardId: string, name: string, distance: number, orbInliers?: number): CardCandidate {
  return { cardId, name, distance, phashDistance: Math.round(distance * 64), orbInliers };
}

test("a strong match with a clear gap is matched", () => {
  const r = scoreCard({
    candidates: [cand("a", "Banette", 0.1), cand("b", "Shuppet", 0.1 + MIN_NAME_GAP + 0.05)],
    ocrName: null,
    ocrConfidence: null,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(r.status, "matched");
  assert.equal(r.match?.cardId, "a");
  assert.equal(r.quantity, 3);
  assert.ok(r.evidence.reasons.length > 0);
});

test("other printings of the same name don't count as competition", () => {
  const r = scoreCard({
    candidates: [cand("a1", "Banette", 0.1), cand("a2", "Banette", 0.105), cand("b", "Shuppet", 0.25)],
    ocrName: null,
    ocrConfidence: null,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(r.status, "matched");
});

test("close differently-named candidates need review unless ORB or OCR separates them", () => {
  const candidates = [cand("a", "Banette", 0.15), cand("b", "Shuppet", 0.16)];
  assert.equal(needsOrb(candidates), true);
  const plain = scoreCard({ candidates, ocrName: null, ocrConfidence: null, quantity: qty, supertypeOf });
  assert.equal(plain.status, "needs_review");

  const withOrb = scoreCard({
    candidates: [cand("a", "Banette", 0.15, ORB_MIN_INLIERS + 10), cand("b", "Shuppet", 0.16, 4)],
    ocrName: null,
    ocrConfidence: null,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(withOrb.status, "matched");

  const withOcr = scoreCard({ candidates, ocrName: "Banette", ocrConfidence: 90, quantity: qty, supertypeOf });
  assert.equal(withOcr.status, "matched");
  assert.equal(withOcr.evidence.ocrAgrees, true);
});

test("a confident name read picks the matching candidate", () => {
  const r = scoreCard({
    candidates: [cand("b", "Shuppet", 0.15), cand("a", "Banette", 0.16)],
    ocrName: "Banette",
    ocrConfidence: 88,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(r.match?.cardId, "a");
});

test("weak artwork is never matched automatically", () => {
  const loose = scoreCard({
    candidates: [cand("a", "Banette", MATCH_MAX_DISTANCE + 0.05)],
    ocrName: null,
    ocrConfidence: null,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(loose.status, "needs_review");
  assert.equal(loose.confidence, "low");

  const none = scoreCard({
    candidates: [cand("a", "Banette", REVIEW_MAX_DISTANCE + 0.05)],
    ocrName: null,
    ocrConfidence: null,
    quantity: qty,
    supertypeOf,
  });
  assert.equal(none.status, "unmatched");
  assert.equal(none.match, null);
});

test("a matched card with an unreadable or illegal quantity goes to quantity review", () => {
  const candidates = [cand("a", "Banette", 0.1), cand("b", "Shuppet", 0.3)];
  const missing = scoreCard({
    candidates,
    ocrName: null,
    ocrConfidence: null,
    quantity: parseQuantity(null, null),
    supertypeOf,
  });
  assert.equal(missing.status, "quantity_review");
  assert.equal(missing.quantity, null);

  const illegal = scoreCard({
    candidates,
    ocrName: null,
    ocrConfidence: null,
    quantity: parseQuantity("8", 90, 59, "template", 0),
    supertypeOf,
  });
  assert.equal(illegal.status, "quantity_review");
  assert.equal(illegal.quantity, null);
  assert.match(illegal.quantityProblem ?? "", /only run 4/);
});

test("fuzzy name matching tolerates OCR noise", () => {
  assert.ok(namesMatch("Lillies Determination", "Lillie's Determination"));
  assert.ok(namesMatch("Bosss Orders", "Boss's Orders"));
  assert.ok(!namesMatch("Banette", "Dhelmise"));
});
