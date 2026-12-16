/// <reference lib="webworker" />

import { cropBadgeForOcr, cropNameStrip } from "../services/cardCropper";
import {
  STRATEGIES,
  cellsFromManualGrid,
  singleCardRawLayout,
  toDetectedLayout,
} from "../services/cardDetector";
import { matchCard, parseIndex, type ParsedIndex } from "../services/cardMatcher";
import {
  badgeDigitPattern,
  buildDigitTemplates,
  readBadgeDigits,
  renderDigitInBrowser,
  type DigitTemplates,
} from "../services/digitTemplates";
import { prepareImage, type PreparedImage } from "../services/imagePreprocessor";
import { loadOpenCv, orbInliers } from "../services/orbVerifier";
import { DIGIT_MIN_MARGIN, DIGIT_MIN_SCORE } from "../services/quantityExtractor";
import type { RawLayout, RgbaImage } from "../types/deckRecognition";
import { CARD_SIZE, clampBox, cropRgba, scaleBox } from "../utils/imageGeometry";
import { needsOrb, normalizeName } from "../utils/recognitionScoring";
import type { WorkerCellResult, WorkerRequest, WorkerResponse } from "./protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const BATCH = 8;
const ORB_CANDIDATES = 3;

let index: ParsedIndex | null = null;
let prepared: PreparedImage | null = null;
let templates: DigitTemplates | null = null;
const referenceCache = new Map<string, Promise<RgbaImage | null>>();

function post(message: WorkerResponse) {
  scope.postMessage(message);
}

function nextTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function loadReference(url: string): Promise<RgbaImage | null> {
  let pending = referenceCache.get(url);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(`/api/cards/image?url=${encodeURIComponent(url)}`);
      if (!res.ok) return null;
      const bitmap = await createImageBitmap(await res.blob());
      const canvas = new OffscreenCanvas(CARD_SIZE.w, CARD_SIZE.h);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0, CARD_SIZE.w, CARD_SIZE.h);
      bitmap.close();
      const { data } = ctx.getImageData(0, 0, CARD_SIZE.w, CARD_SIZE.h);
      return { data, width: CARD_SIZE.w, height: CARD_SIZE.h };
    })().catch(() => null);
    referenceCache.set(url, pending);
  }
  return pending;
}

async function verifyWithOrb(runId: number, results: WorkerCellResult[], notes: string[]) {
  const ambiguous = results.filter((r) => needsOrb(r.candidates));
  if (!ambiguous.length || !index || !prepared) return;
  post({ type: "progress", runId, stage: "verifying", done: 0, total: ambiguous.length });
  let cv;
  try {
    cv = await loadOpenCv();
  } catch {
    notes.push("Feature verification (ORB) couldn't load, so close matches are left for review.");
    return;
  }
  let done = 0;
  for (const result of ambiguous) {
    const query = cropRgba(prepared.image, result.cell.cardBox, CARD_SIZE.w, CARD_SIZE.h);
    // Best candidate per distinct name, so ORB separates different cards.
    const picks: typeof result.candidates = [];
    for (const c of result.candidates) {
      if (!picks.some((p) => normalizeName(p.name) === normalizeName(c.name))) picks.push(c);
      if (picks.length === ORB_CANDIDATES) break;
    }
    for (const candidate of picks) {
      const card = index.cards[index.byId.get(candidate.cardId)!];
      if (!card?.imageSmall) continue;
      const reference = await loadReference(card.imageSmall);
      if (!reference) continue;
      try {
        candidate.orbInliers = orbInliers(cv, query, reference);
      } catch {
        /* leave this candidate unverified */
      }
    }
    post({ type: "progress", runId, stage: "verifying", done: ++done, total: ambiguous.length });
  }
}

async function analyzeLayout(runId: number, raw: RawLayout, strategy: string) {
  if (!prepared || !index) return;
  const layout = toDetectedLayout(raw, prepared.scale, strategy);
  const img = prepared.image;
  templates ??= await buildDigitTemplates(renderDigitInBrowser);

  const total = layout.cells.length;
  post({ type: "progress", runId, stage: "matching", done: 0, total });
  const results: WorkerCellResult[] = [];
  for (let start = 0; start < total; start += BATCH) {
    for (const cell of layout.cells.slice(start, start + BATCH)) {
      const nameStrip = cropNameStrip(img, cell.cardBox);
      results.push({
        cell,
        candidates: matchCard(img, cell.cardBox, index),
        digit: null,
        badgeOcr: null,
        nameStrip,
        nameNote: nameStrip ? null : "Card is too small in this image to read its name.",
      });
    }
    post({ type: "progress", runId, stage: "matching", done: Math.min(total, start + BATCH), total });
    await nextTick();
  }

  const patterns = layout.cells.map((c) => (c.badgeBox ? badgeDigitPattern(img, c.badgeBox) : null));
  const reads = readBadgeDigits(patterns, templates);
  results.forEach((r, i) => {
    r.digit = reads[i];
    const weak = !reads[i] || reads[i]!.score < DIGIT_MIN_SCORE || reads[i]!.margin < DIGIT_MIN_MARGIN;
    if (weak && r.cell.badgeBox) r.badgeOcr = cropBadgeForOcr(img, r.cell.badgeBox);
  });

  const notes = [...layout.notes];
  await verifyWithOrb(runId, results, notes);
  post({
    type: "result",
    runId,
    layout,
    cells: results,
    notes,
    width: prepared.originalWidth,
    height: prepared.originalHeight,
  });
}

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (message.type === "init") {
    index = parseIndex(message.rows);
    return;
  }
  const runId = message.runId;
  try {
    if (!index) throw new Error("Recognition index not loaded");
    if (message.type === "analyze") {
      post({ type: "progress", runId, stage: "preparing" });
      prepared = prepareImage(message.bitmap);
      message.bitmap.close();
      post({ type: "progress", runId, stage: "detecting" });
      await nextTick();
      for (const strategy of STRATEGIES) {
        const raw = strategy.detect(prepared.image);
        if (raw && raw.cells.length >= 4) {
          await analyzeLayout(runId, raw, strategy.id);
          return;
        }
      }
      post({ type: "no_grid", runId, width: prepared.originalWidth, height: prepared.originalHeight });
      return;
    }
    if (message.type === "analyze_single") {
      post({ type: "progress", runId, stage: "preparing" });
      if (message.bitmap) {
        prepared = prepareImage(message.bitmap);
        message.bitmap.close();
      }
      if (!prepared) throw new Error("No image loaded");
      post({ type: "progress", runId, stage: "matching", done: 0, total: 1 });
      await nextTick();
      const scaledBox = message.cardBox
        ? clampBox(
            scaleBox(message.cardBox, prepared.scale),
            prepared.image.width,
            prepared.image.height,
          )
        : undefined;
      const raw = singleCardRawLayout(prepared.image, scaledBox);
      await analyzeLayout(runId, raw, "single-card");
      return;
    }
    if (message.type === "regrid") {
      if (!prepared) throw new Error("No image loaded");
      post({ type: "progress", runId, stage: "detecting" });
      await analyzeLayout(runId, cellsFromManualGrid(prepared.image, prepared.scale, message.manual), "manual");
    }
  } catch (error) {
    post({
      type: "error",
      runId,
      code: "processing_failed",
      message: error instanceof Error ? error.message : "Recognition failed",
    });
  }
};
