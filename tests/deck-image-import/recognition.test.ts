import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";

import { TournamentPosterStrategy } from "../../src/features/deck-image-import/services/cardDetector";
import { matchCard, parseIndex } from "../../src/features/deck-image-import/services/cardMatcher";
import {
  badgeDigitPattern,
  buildDigitTemplates,
  readBadgeDigits,
} from "../../src/features/deck-image-import/services/digitTemplates";
import { initOpenCv, orbInliers } from "../../src/features/deck-image-import/services/orbVerifier";
import { quantityFromDigit } from "../../src/features/deck-image-import/services/quantityExtractor";
import type { RgbaImage } from "../../src/features/deck-image-import/types/deckRecognition";
import { CARD_SIZE, cropRgba } from "../../src/features/deck-image-import/utils/imageGeometry";
import { scoreCard } from "../../src/features/deck-image-import/utils/recognitionScoring";
import { encodeJpeg, loadIndexRows, loadRgba, POSTER_PATH, POSTER_QUANTITIES } from "./helpers";
import { renderDigitInNode } from "./render-digit";

/** Card names on the reference poster, in grid order. */
const POSTER_NAMES = [
  "Shuppet",
  "Banette",
  "Dhelmise",
  "Dunsparce",
  "Dudunsparce",
  "Dudunsparce ex",
  "Poltchageist",
  "Sinistcha",
  "Lillie's Clefairy ex",
  "Latias ex",
  "Bloodmoon Ursaluna ex",
  "Gwynn",
  "Lillie's Determination",
  "Boss's Orders",
  "Naveen",
  "Poké Pad",
  "Ultra Ball",
  "Night Stretcher",
  "Buddy-Buddy Poffin",
  "Prism Tower",
  "Telepathic Psychic Energy",
  "Basic Psychic Energy",
  "Legacy Energy",
];

const rows = loadIndexRows();
const skip = rows ? false : "card hash snapshot not built (npm run sync:card-hashes)";

async function recognize(img: RgbaImage) {
  const index = parseIndex(rows!);
  const supertypes = new Map(rows!.map((r) => [r[0], r[4]]));
  const layout = TournamentPosterStrategy.detect(img)!;
  const templates = await buildDigitTemplates(renderDigitInNode);
  const digits = readBadgeDigits(
    layout.cells.map((c) => (c.badgeBox ? badgeDigitPattern(img, c.badgeBox) : null)),
    templates,
  );
  return layout.cells.map((cell, i) =>
    scoreCard({
      candidates: matchCard(img, cell.cardBox, index),
      ocrName: null,
      ocrConfidence: null,
      quantity: quantityFromDigit(digits[i]),
      supertypeOf: (id) => supertypes.get(id) ?? null,
    }),
  );
}

test("recognises every card and quantity on the reference poster", { skip }, async () => {
  const results = await recognize(await loadRgba(POSTER_PATH));
  assert.deepEqual(
    results.map((r) => r.match?.name),
    POSTER_NAMES,
  );
  assert.deepEqual(
    results.map((r) => r.quantity),
    POSTER_QUANTITIES,
  );
  for (const [i, r] of results.entries()) {
    assert.equal(r.status, "matched", `${POSTER_NAMES[i]}: ${r.evidence.reasons.join(" ")}`);
  }
});

test("a smaller, recompressed poster never auto-matches the wrong card", { skip }, async () => {
  const poster = await loadRgba(POSTER_PATH);
  const results = await recognize(await loadRgba(await encodeJpeg(poster, 60, 520)));
  assert.equal(results.length, POSTER_NAMES.length);
  let matched = 0;
  for (const [i, r] of results.entries()) {
    if (r.status === "matched" || r.status === "quantity_review") {
      assert.equal(r.match?.name, POSTER_NAMES[i]);
      matched++;
    }
  }
  assert.ok(matched >= 20, `only ${matched} cards matched`);
});

const OPENCV_PATH = join(process.cwd(), "public/vendor/opencv/opencv.js");

test(
  "ORB finds many more inliers for the same card than for a different one",
  { skip: existsSync(OPENCV_PATH) ? false : "OpenCV.js not copied (npm install)", timeout: 60_000 },
  async () => {
    // Same build the worker loads from /vendor/opencv; in Node it needs require().
    const cv = await initOpenCv(createRequire(import.meta.url)(OPENCV_PATH));

    const poster = await loadRgba(POSTER_PATH);
    const layout = TournamentPosterStrategy.detect(poster)!;
    const crop = (i: number) => cropRgba(poster, layout.cells[i].cardBox, CARD_SIZE.w, CARD_SIZE.h);
    const query = crop(1);
    const sameCard = await loadRgba(await encodeJpeg(query, 70, Math.round(CARD_SIZE.w * 1.3)));
    const same = orbInliers(cv, query, sameCard);
    const other = orbInliers(cv, query, crop(12));
    assert.ok(same > other * 2, `same ${same} vs other ${other}`);
    assert.ok(same >= 12, `same-card inliers ${same}`);
  },
);
