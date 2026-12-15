import assert from "node:assert/strict";
import { test } from "node:test";

import { TournamentPosterStrategy } from "../../src/features/deck-image-import/services/cardDetector";
import {
  computeCardHashes,
  hamming,
  HASH_VERSION,
} from "../../src/features/deck-image-import/services/imageHasher";
import { CARD_SIZE, cropRgba } from "../../src/features/deck-image-import/utils/imageGeometry";
import type { Box, RgbaImage } from "../../src/features/deck-image-import/types/deckRecognition";
import { encodeJpeg, loadRgba, POSTER_PATH } from "./helpers";

const crop = (img: RgbaImage, box: Box) => cropRgba(img, box, CARD_SIZE.w, CARD_SIZE.h);

test("hashes are deterministic", async () => {
  const img = await loadRgba(POSTER_PATH);
  const a = computeCardHashes(img);
  const b = computeCardHashes(img);
  assert.deepEqual(a, b);
  assert.equal(a.artPhash.length, 16);
  assert.equal(a.artLayout.length, 96);
  assert.equal(HASH_VERSION, 1);
});

test("card hashes survive resizing and JPEG re-encoding", async () => {
  const poster = await loadRgba(POSTER_PATH);
  const layout = TournamentPosterStrategy.detect(poster)!;
  const cards = layout.cells.slice(0, 8).map((c) => crop(poster, c.cardBox));

  for (const card of cards) {
    const base = computeCardHashes(card);
    const variant = computeCardHashes(await loadRgba(await encodeJpeg(card, 60, Math.round(card.width * 0.6))));
    assert.ok(hamming(base.artPhash, variant.artPhash) <= 10, "pHash drifted too far");
    assert.ok(hamming(base.artDhash, variant.artDhash) <= 12, "dHash drifted too far");
  }
});

test("different cards hash far apart", async () => {
  const poster = await loadRgba(POSTER_PATH);
  const layout = TournamentPosterStrategy.detect(poster)!;
  const hashes = layout.cells.map((c) => computeCardHashes(crop(poster, c.cardBox)));
  let close = 0;
  let pairs = 0;
  for (let i = 0; i < hashes.length; i++) {
    for (let j = i + 1; j < hashes.length; j++) {
      pairs++;
      if (hamming(hashes[i].artPhash, hashes[j].artPhash) <= 10) close++;
    }
  }
  assert.ok(close / pairs < 0.05, `${close}/${pairs} distinct card pairs look alike`);
});
