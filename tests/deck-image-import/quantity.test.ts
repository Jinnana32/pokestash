import assert from "node:assert/strict";
import { test } from "node:test";

import { TournamentPosterStrategy } from "../../src/features/deck-image-import/services/cardDetector";
import {
  badgeDigitPattern,
  buildDigitTemplates,
  readBadgeDigits,
} from "../../src/features/deck-image-import/services/digitTemplates";
import {
  maxCopiesFor,
  parseQuantity,
  quantityFromDigit,
} from "../../src/features/deck-image-import/services/quantityExtractor";
import { loadRgba, POSTER_PATH, POSTER_QUANTITIES } from "./helpers";
import { renderDigitInNode } from "./render-digit";

test("reads every badge quantity on the reference poster", async () => {
  const img = await loadRgba(POSTER_PATH);
  const layout = TournamentPosterStrategy.detect(img)!;
  const templates = await buildDigitTemplates(renderDigitInNode);
  const reads = readBadgeDigits(
    layout.cells.map((c) => badgeDigitPattern(img, c.badgeBox!)),
    templates,
  );
  const quantities = reads.map((r) => quantityFromDigit(r));
  assert.deepEqual(
    quantities.map((q) => q.quantity),
    POSTER_QUANTITIES,
  );
  assert.equal(
    quantities.reduce((sum, q) => sum + (q.quantity ?? 0), 0),
    60,
  );
  for (const [i, q] of quantities.entries()) {
    assert.equal(q.problem, null, `badge ${i}: ${q.problem}`);
  }
});

test("never assumes a quantity when nothing was read", () => {
  const missing = quantityFromDigit(null);
  assert.equal(missing.quantity, null);
  assert.ok(missing.problem);

  const garbage = parseQuantity("?", 90);
  assert.equal(garbage.quantity, null);
  assert.ok(garbage.problem);
});

test("flags weak and out-of-range reads", () => {
  const weak = quantityFromDigit({ text: "3", score: 0.6, margin: 0.05 });
  assert.equal(weak.quantity, 3);
  assert.ok(weak.problem);

  const tooMany = parseQuantity("7", 95, maxCopiesFor("Ultra Ball", "Trainer"));
  assert.equal(tooMany.quantity, null);
  assert.ok(tooMany.problem);

  const energy = parseQuantity("12", 95, maxCopiesFor("Basic Psychic Energy", "Energy"));
  assert.equal(energy.quantity, 12);
  assert.equal(energy.problem, null);

  const lowOcr = parseQuantity("2", 30);
  assert.equal(lowOcr.quantity, 2);
  assert.ok(lowOcr.problem);
});
