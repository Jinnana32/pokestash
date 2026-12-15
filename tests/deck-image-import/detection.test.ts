import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cellsFromManualGrid,
  TournamentPosterStrategy,
  toDetectedLayout,
} from "../../src/features/deck-image-import/services/cardDetector";
import { CARD_ASPECT } from "../../src/features/deck-image-import/utils/imageGeometry";
import { encodeJpeg, loadRgba, POSTER_PATH } from "./helpers";

test("detects the 3-row decklist grid on the reference poster", async () => {
  const img = await loadRgba(POSTER_PATH);
  const raw = TournamentPosterStrategy.detect(img);
  assert.ok(raw, "grid should be found");
  assert.equal(raw.cells.length, 23);
  assert.equal(raw.rows, 3);
  assert.equal(raw.cols, 8);
  const perRow = [0, 1, 2].map((r) => raw.cells.filter((c) => c.row === r).length);
  assert.deepEqual(perRow, [8, 8, 7]);

  for (const cell of raw.cells) {
    const aspect = cell.cardBox.w / cell.cardBox.h;
    assert.ok(Math.abs(aspect - CARD_ASPECT) < 0.05, `cell ${cell.index} aspect ${aspect}`);
    assert.ok(cell.badgeBox, `cell ${cell.index} has a badge`);
  }
  // Cells are in reading order.
  for (let i = 1; i < raw.cells.length; i++) {
    const a = raw.cells[i - 1];
    const b = raw.cells[i];
    assert.ok(a.row < b.row || (a.row === b.row && a.col < b.col));
  }
});

test("detection survives a downscaled JPEG re-encode", async () => {
  const img = await loadRgba(POSTER_PATH);
  const smaller = await loadRgba(await encodeJpeg(img, 70, 640));
  const raw = TournamentPosterStrategy.detect(smaller);
  assert.ok(raw);
  assert.equal(raw.cells.length, 23);
});

test("detected boxes map back to original image coordinates", async () => {
  const img = await loadRgba(POSTER_PATH);
  const raw = TournamentPosterStrategy.detect(img)!;
  const layout = toDetectedLayout(raw, 0.5, TournamentPosterStrategy.id);
  assert.equal(layout.cells[0].sourceBox.w, Math.round(raw.cells[0].cardBox.w * 2));
  assert.ok(layout.gridBox.w > 0 && layout.gridBox.h > 0);
});

test("manual grid produces one cell per slot and honours the last-row count", async () => {
  const img = await loadRgba(POSTER_PATH);
  const auto = toDetectedLayout(TournamentPosterStrategy.detect(img)!, 1, "auto");
  const raw = cellsFromManualGrid(img, 1, { box: auto.gridBox, rows: 3, cols: 8, lastRowCount: 7 });
  assert.equal(raw.cells.length, 23);
  const found = raw.cells.filter((c) => c.badgeBox).length;
  assert.ok(found >= 20, `badges found in ${found} manual cells`);
});

test("an image without a card grid is rejected", () => {
  const width = 400;
  const height = 300;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 30 + ((i / 4) % width) / 4;
    data[i + 1] = 60;
    data[i + 2] = 120;
    data[i + 3] = 255;
  }
  assert.equal(TournamentPosterStrategy.detect({ data, width, height }), null);
});
