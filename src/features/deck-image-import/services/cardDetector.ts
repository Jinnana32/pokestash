import type {
  Box,
  DetectedCell,
  DetectedLayout,
  ManualGrid,
  RawLayout,
  RecognitionStrategy,
  RgbaImage,
} from "../types/deckRecognition";
import {
  CARD_ASPECT,
  clampBox,
  inscribedCenterCardBox,
  median,
  roundBox,
  scaleBox,
} from "../utils/imageGeometry";
import { boxBlur, sobel, toGray, type Gradients } from "./imagePreprocessor";

type Blob = { box: Box; area: number; fill: number; cx: number; cy: number };

/** Saturated red, as used by tournament-poster quantity badges. */
function isBadgeRed(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max !== r || max < 120) return false;
  const saturation = (max - min) / max;
  if (saturation < 0.5) return false;
  // Hue within roughly ±20° of pure red.
  const hue = (60 * (g - b)) / (max - min);
  return hue > -20 && hue < 20;
}

export function redMask(img: RgbaImage): Uint8Array {
  const mask = new Uint8Array(img.width * img.height);
  for (let i = 0; i < mask.length; i++) {
    const o = i * 4;
    if (isBadgeRed(img.data[o], img.data[o + 1], img.data[o + 2])) mask[i] = 1;
  }
  return mask;
}

function connectedBlobs(mask: Uint8Array, width: number, height: number, minArea: number): Blob[] {
  const labels = new Int32Array(width * height);
  const stack = new Int32Array(width * height);
  const blobs: Blob[] = [];
  let label = 0;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    label++;
    let top = 0;
    stack[top++] = start;
    labels[start] = label;
    let x0 = width;
    let x1 = 0;
    let y0 = height;
    let y1 = 0;
    let area = 0;
    while (top) {
      const p = stack[--top];
      const x = p % width;
      const y = (p - x) / width;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        y > 0 ? p - width : -1,
        y < height - 1 ? p + width : -1,
      ];
      for (const q of neighbours) {
        if (q < 0 || !mask[q] || labels[q]) continue;
        labels[q] = label;
        stack[top++] = q;
      }
    }
    if (area < minArea) continue;
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    blobs.push({ box: { x: x0, y: y0, w, h }, area, fill: area / (w * h), cx: x0 + w / 2, cy: y0 + h / 2 });
  }
  return blobs;
}

function maskFraction(mask: Uint8Array, width: number, height: number, box: Box) {
  const b = roundBox(clampBox(box, width, height));
  let hits = 0;
  for (let y = b.y; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) hits += mask[y * width + x];
  }
  return hits / Math.max(1, b.w * b.h);
}

/** Badge-shaped blobs that share the most common size (the grid's badges). */
function badgeCandidates(blobs: Blob[]): { badges: Blob[]; w: number; h: number } | null {
  const shaped = blobs.filter((b) => {
    const aspect = b.box.w / b.box.h;
    return aspect > 0.65 && aspect < 1.5 && b.fill > 0.4 && b.fill < 0.95;
  });
  if (shaped.length < 4) return null;
  let best: Blob[] = [];
  for (const seed of shaped) {
    const group = shaped.filter(
      (b) =>
        b.box.h > seed.box.h * 0.75 &&
        b.box.h < seed.box.h * 1.33 &&
        b.box.w > seed.box.w * 0.7 &&
        b.box.w < seed.box.w * 1.43,
    );
    if (group.length > best.length) best = group;
  }
  if (best.length < 4) return null;
  return {
    badges: best,
    w: median(best.map((b) => b.box.w)),
    h: median(best.map((b) => b.box.h)),
  };
}

/** Smallest regular spacing explaining a set of 1D positions. */
function estimatePitch(positions: number[], minPitch: number): number | null {
  const sorted = [...positions].sort((a, b) => a - b);
  const diffs: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i] - sorted[i - 1];
    if (d >= minPitch) diffs.push(d);
  }
  if (!diffs.length) return null;
  const base = Math.min(...diffs.filter((d) => d >= median(diffs) * 0.6));
  const normalized = diffs.map((d) => d / Math.max(1, Math.round(d / base)));
  return median(normalized);
}

function clusterRows(badges: Blob[], tolerance: number): Blob[][] {
  const sorted = [...badges].sort((a, b) => a.cy - b.cy);
  const rows: Blob[][] = [];
  for (const b of sorted) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(b.cy - median(row.map((r) => r.cy))) < tolerance) row.push(b);
    else rows.push([b]);
  }
  return rows;
}

type GridCell = { row: number; col: number; cx: number; cy: number; badgeBox: Box; inferred: boolean };

function locateGrid(img: RgbaImage, mask: Uint8Array) {
  const minArea = Math.max(12, (img.width * img.height) / 40000);
  const found = badgeCandidates(connectedBlobs(mask, img.width, img.height, minArea));
  if (!found) return null;
  const { w: bw, h: bh } = found;

  const rows = clusterRows(found.badges, bh * 0.6).filter((r) => r.length >= 2);
  const badges = rows.flat();
  if (badges.length < 4) return null;

  const pitchX = estimatePitch(
    rows.flatMap((r) => r.map((b) => b.cx)).length ? rows.flatMap((r) => r.map((b) => b.cx)) : [],
    bw * 1.5,
  );
  if (!pitchX) return null;
  const rowYs = rows.map((r) => median(r.map((b) => b.cy)));
  const pitchY =
    rowYs.length > 1 ? estimatePitch(rowYs, bh * 2) ?? pitchX / CARD_ASPECT : pitchX / CARD_ASPECT;

  // Align every badge to integer grid coordinates; drop the ones that don't fit.
  const x0 = Math.min(...badges.map((b) => b.cx));
  const y0 = Math.min(...rowYs);
  const placed = new Map<string, GridCell>();
  for (const b of badges) {
    const col = Math.round((b.cx - x0) / pitchX) + 0;
    const row = Math.round((b.cy - y0) / pitchY) + 0;
    if (Math.abs(b.cx - x0 - col * pitchX) > pitchX * 0.3) continue;
    if (Math.abs(b.cy - y0 - row * pitchY) > pitchY * 0.3) continue;
    placed.set(`${row}:${col}`, { row, col, cx: b.cx, cy: b.cy, badgeBox: b.box, inferred: false });
  }
  if (placed.size < 4) return null;

  // Refine the origin from the placed badges.
  const cells = [...placed.values()];
  const ox = median(cells.map((c) => c.cx - c.col * pitchX));
  const oy = median(cells.map((c) => c.cy - c.row * pitchY));
  const cols = Math.max(...cells.map((c) => c.col)) + 1;
  let rowsCount = Math.max(...cells.map((c) => c.row)) + 1;

  // Fill gaps where a badge merged with red artwork, and probe one extra row for a short last row.
  const notes: string[] = [];
  let inferredCount = 0;
  for (let row = 0; row <= rowsCount; row++) {
    for (let col = 0; col < cols; col++) {
      const key = `${row}:${col}`;
      if (placed.has(key)) continue;
      const cx = ox + col * pitchX;
      const cy = oy + row * pitchY;
      const box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
      if (box.y + box.h > img.height || box.x + box.w > img.width) continue;
      if (maskFraction(mask, img.width, img.height, box) >= 0.3) {
        placed.set(key, { row, col, cx, cy, badgeBox: box, inferred: true });
        inferredCount++;
        if (row === rowsCount) rowsCount++;
      }
    }
  }
  // Poster rows fill left to right, so a slot before the last card of its row
  // always holds a card even when its badge wasn't visible.
  for (let row = 0; row < rowsCount; row++) {
    const lastCol = Math.max(-1, ...[...placed.values()].filter((c) => c.row === row).map((c) => c.col));
    for (let col = 0; col < lastCol; col++) {
      const key = `${row}:${col}`;
      if (placed.has(key)) continue;
      const cx = ox + col * pitchX;
      const cy = oy + row * pitchY;
      placed.set(key, { row, col, cx, cy, badgeBox: { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }, inferred: true });
      inferredCount++;
    }
  }

  if (inferredCount) {
    notes.push(
      `${inferredCount} quantity ${inferredCount === 1 ? "badge was" : "badges were"} located from the grid spacing.`,
    );
  }

  return { cells: [...placed.values()], pitchX, pitchY, bw, bh, cols, rows: rowsCount, notes };
}

function columnProfile(grad: Gradients, x0: number, x1: number, y0: number, y1: number) {
  const { gx, width, height } = grad;
  const xa = Math.max(1, Math.floor(x0));
  const xb = Math.min(width - 2, Math.ceil(x1));
  const ya = Math.max(1, Math.floor(y0));
  const yb = Math.min(height - 2, Math.ceil(y1));
  const out = new Float32Array(Math.max(0, xb - xa + 1));
  for (let x = xa; x <= xb; x++) {
    let sum = 0;
    for (let y = ya; y <= yb; y++) sum += gx[y * width + x];
    out[x - xa] = sum / Math.max(1, yb - ya + 1);
  }
  return { start: xa, values: out };
}

/** Mean vertical gradient per row, skipping columns in [skip0, skip1]. */
function rowProfile(grad: Gradients, x0: number, x1: number, y0: number, y1: number, skip0 = 0, skip1 = -1) {
  const { gy, width, height } = grad;
  const xa = Math.max(1, Math.floor(x0));
  const xb = Math.min(width - 2, Math.ceil(x1));
  const ya = Math.max(1, Math.floor(y0));
  const yb = Math.min(height - 2, Math.ceil(y1));
  const out = new Float32Array(Math.max(0, yb - ya + 1));
  for (let y = ya; y <= yb; y++) {
    let sum = 0;
    let n = 0;
    for (let x = xa; x <= xb; x++) {
      if (x >= skip0 && x <= skip1) continue;
      sum += gy[y * width + x];
      n++;
    }
    out[y - ya] = sum / Math.max(1, n);
  }
  return { start: ya, values: out };
}

function sampleProfile(profile: { start: number; values: Float32Array }, at: number) {
  const i = at - profile.start;
  const i0 = Math.floor(i);
  if (i0 < 0 || i0 + 1 >= profile.values.length) return 0;
  // Max of the neighbourhood tolerates 1px JPEG blur around edges.
  return Math.max(profile.values[i0], profile.values[i0 + 1]);
}

/**
 * Fits one card size and badge offset for the whole grid by aligning card
 * outlines with image edges across every cell. Cards in a poster grid share
 * a size, so fitting them together is far more stable than per card.
 */
function fitCardGeometry(grad: Gradients, grid: NonNullable<ReturnType<typeof locateGrid>>) {
  const { cells, pitchX, pitchY, bh } = grid;
  const step = Math.max(0.5, pitchX / 120);

  // Horizontal: card width and centre offset from the badge.
  const colProfiles = cells.map((c) =>
    columnProfile(grad, c.cx - pitchX * 0.75, c.cx + pitchX * 0.75, c.cy - pitchY * 0.8, c.cy - bh * 0.8),
  );
  let bestW = pitchX * 0.9;
  let bestDx = 0;
  let bestScore = -1;
  for (let w = pitchX * 0.7; w <= pitchX * 1.0; w += step) {
    for (let dx = -pitchX * 0.12; dx <= pitchX * 0.12; dx += step) {
      let score = 0;
      cells.forEach((c, i) => {
        score += sampleProfile(colProfiles[i], c.cx + dx - w / 2) + sampleProfile(colProfiles[i], c.cx + dx + w / 2);
      });
      if (score > bestScore) {
        bestScore = score;
        bestW = w;
        bestDx = dx;
      }
    }
  }

  // Vertical: card bottom relative to the badge centre, and aspect ratio. The
  // badge's own high-contrast outline would otherwise outscore blurry card edges.
  const rowProfiles = cells.map((c) =>
    rowProfile(
      grad,
      c.cx + bestDx - bestW * 0.45,
      c.cx + bestDx + bestW * 0.45,
      c.cy - pitchY * 1.3,
      c.cy + bh * 2.5,
      c.badgeBox.x - c.badgeBox.w * 0.5 - 1,
      c.badgeBox.x + c.badgeBox.w * 1.5 + 1,
    ),
  );
  let bestDy = bh;
  let bestAspect = CARD_ASPECT;
  bestScore = -1;
  for (let aspect = CARD_ASPECT - 0.03; aspect <= CARD_ASPECT + 0.03; aspect += 0.005) {
    const h = bestW / aspect;
    if (h > pitchY * 1.05) continue;
    for (let dy = -bh * 2.5; dy <= bh * 2; dy += step) {
      let score = 0;
      cells.forEach((c, i) => {
        const bottom = c.cy + dy;
        score += sampleProfile(rowProfiles[i], bottom) + sampleProfile(rowProfiles[i], bottom - h);
      });
      if (score > bestScore) {
        bestScore = score;
        bestDy = dy;
        bestAspect = aspect;
      }
    }
  }
  return { w: bestW, h: bestW / bestAspect, dx: bestDx, dy: bestDy };
}

export const TournamentPosterStrategy: RecognitionStrategy = {
  id: "tournament-poster",
  label: "Tournament deck poster",
  detect(img: RgbaImage): RawLayout | null {
    const mask = redMask(img);
    const grid = locateGrid(img, mask);
    if (!grid) return null;
    const grad = sobel(boxBlur(toGray(img)));
    const geo = fitCardGeometry(grad, grid);

    const cells = grid.cells
      .sort((a, b) => a.row - b.row || a.col - b.col)
      .map((c, index) => ({
        index,
        row: c.row,
        col: c.col,
        cardBox: clampBox(
          { x: c.cx + geo.dx - geo.w / 2, y: c.cy + geo.dy - geo.h, w: geo.w, h: geo.h },
          img.width,
          img.height,
        ),
        badgeBox: c.badgeBox,
        inferred: c.inferred,
      }));
    return { rows: grid.rows, cols: grid.cols, cells, notes: grid.notes };
  },
};

export const STRATEGIES: RecognitionStrategy[] = [TournamentPosterStrategy];

/** One card region for camera capture / single-photo matching. */
export function singleCardRawLayout(
  img: RgbaImage,
  cardBox?: Box,
): RawLayout {
  const box = clampBox(
    cardBox ?? inscribedCenterCardBox(img.width, img.height),
    img.width,
    img.height,
  );
  return {
    rows: 1,
    cols: 1,
    cells: [
      {
        index: 0,
        row: 0,
        col: 0,
        cardBox: box,
        badgeBox: null,
        inferred: false,
      },
    ],
    notes: [cardBox ? "Card region adjusted." : "Card centered in frame."],
  };
}

/** Maps a processing-space layout back to original-image coordinates. */
export function toDetectedLayout(raw: RawLayout, scale: number, strategy: string): DetectedLayout {
  const inv = 1 / scale;
  const cells: DetectedCell[] = raw.cells.map((c) => ({ ...c, sourceBox: roundBox(scaleBox(c.cardBox, inv)) }));
  const xs = cells.map((c) => c.sourceBox.x);
  const ys = cells.map((c) => c.sourceBox.y);
  const x2 = cells.map((c) => c.sourceBox.x + c.sourceBox.w);
  const y2 = cells.map((c) => c.sourceBox.y + c.sourceBox.h);
  const gridBox = cells.length
    ? { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...x2) - Math.min(...xs), h: Math.max(...y2) - Math.min(...ys) }
    : { x: 0, y: 0, w: 0, h: 0 };
  return { strategy, rows: raw.rows, cols: raw.cols, cells, gridBox, notes: raw.notes };
}

/**
 * Builds cells from a user-drawn grid (fallback when detection fails or is
 * wrong). `manual.box` is in original-image coordinates.
 */
export function cellsFromManualGrid(img: RgbaImage, scale: number, manual: ManualGrid): RawLayout {
  const box = scaleBox(manual.box, scale);
  const cellW = box.w / manual.cols;
  const cellH = box.h / manual.rows;
  const lastRow = Math.min(manual.cols, Math.max(1, manual.lastRowCount ?? manual.cols));
  const mask = redMask(img);
  const cells: RawLayout["cells"] = [];

  for (let row = 0; row < manual.rows; row++) {
    const count = row === manual.rows - 1 ? lastRow : manual.cols;
    for (let col = 0; col < count; col++) {
      const cell = { x: box.x + col * cellW, y: box.y + row * cellH, w: cellW, h: cellH };
      // The card fills the cell width; a badge, if present, sits in the bottom of the cell.
      const cardW = Math.min(cellW * 0.94, cellH * 0.94 * CARD_ASPECT);
      const cardH = cardW / CARD_ASPECT;
      const cardBox = clampBox(
        { x: cell.x + (cellW - cardW) / 2, y: cell.y + cellH * 0.03, w: cardW, h: cardH },
        img.width,
        img.height,
      );
      const searchArea = clampBox(
        { x: cell.x, y: cell.y + cellH * 0.6, w: cellW, h: cellH * 0.4 },
        img.width,
        img.height,
      );
      const local = new Uint8Array(Math.round(searchArea.w) * Math.round(searchArea.h));
      const sw = Math.round(searchArea.w);
      const sh = Math.round(searchArea.h);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          local[y * sw + x] = mask[(Math.round(searchArea.y) + y) * img.width + Math.round(searchArea.x) + x];
        }
      }
      const blob = connectedBlobs(local, sw, sh, Math.max(6, (sw * sh) / 400))
        .filter((b) => b.box.w / b.box.h > 0.6 && b.box.w / b.box.h < 1.6)
        .sort((a, b) => b.area - a.area)[0];
      const badgeBox = blob
        ? { x: searchArea.x + blob.box.x, y: searchArea.y + blob.box.y, w: blob.box.w, h: blob.box.h }
        : null;
      cells.push({ index: cells.length, row, col, cardBox, badgeBox, inferred: !blob });
    }
  }
  return {
    rows: manual.rows,
    cols: manual.cols,
    cells,
    notes: ["Grid set manually."],
  };
}
