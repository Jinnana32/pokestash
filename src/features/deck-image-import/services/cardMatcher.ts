import type {
  Box,
  CardCandidate,
  CardHashes,
  IndexCard,
  IndexRow,
  RgbaImage,
} from "../types/deckRecognition";
import { computeCardHashes, hammingWords, hexToWords, layoutFromHex } from "./imageHasher";

/** Weights of the combined visual distance (sum to 1). */
export const DISTANCE_WEIGHTS = { artPhash: 0.35, artDhash: 0.15, cardDhash: 0.1, layout: 0.4 } as const;
/** Mean absolute 4x4 colour-layout difference treated as "completely different". */
const LAYOUT_FULL = 96;
const TOP_K = 12;

export type ParsedIndex = {
  cards: IndexCard[];
  artP: Uint32Array;
  artD: Uint32Array;
  cardD: Uint32Array;
  layout: Uint8Array;
  byId: Map<string, number>;
};

export function rowToCard(row: IndexRow): IndexCard {
  const [cardId, name, setId, number, supertype, imageSmall, cardDhash, artPhash, artDhash, r, g, b, artLayout] =
    row;
  return {
    cardId,
    name,
    setId,
    number,
    supertype,
    imageSmall,
    cardDhash,
    artPhash,
    artDhash,
    artColor: [r, g, b],
    artLayout,
  };
}

/** Unpacks hashes into typed arrays once, so ranking is a tight loop. */
export function parseIndex(rows: IndexRow[]): ParsedIndex {
  const cards = rows.map(rowToCard);
  const n = cards.length;
  const artP = new Uint32Array(n * 2);
  const artD = new Uint32Array(n * 2);
  const cardD = new Uint32Array(n * 2);
  const layout = new Uint8Array(n * 48);
  const byId = new Map<string, number>();
  cards.forEach((c, i) => {
    [artP[i * 2], artP[i * 2 + 1]] = hexToWords(c.artPhash);
    [artD[i * 2], artD[i * 2 + 1]] = hexToWords(c.artDhash);
    [cardD[i * 2], cardD[i * 2 + 1]] = hexToWords(c.cardDhash);
    layout.set(layoutFromHex(c.artLayout), i * 48);
    byId.set(c.cardId, i);
  });
  return { cards, artP, artD, cardD, layout, byId };
}

type QueryHashes = {
  artP: [number, number];
  artD: [number, number];
  cardD: [number, number];
  layout: Uint8Array;
};

function toQuery(h: CardHashes): QueryHashes {
  return {
    artP: hexToWords(h.artPhash),
    artD: hexToWords(h.artDhash),
    cardD: hexToWords(h.cardDhash),
    layout: layoutFromHex(h.artLayout),
  };
}

/**
 * Small shifts and scales of the detected box. A detected card can be off by a
 * pixel or two, which matters at poster resolution; taking the best variant
 * per reference card absorbs that.
 */
export function boxVariants(box: Box): Box[] {
  const out: Box[] = [];
  for (const s of [1, 0.97, 1.03]) {
    const w = box.w * s;
    const h = box.h * s;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const shifts = s === 1 ? [-0.02, 0, 0.02] : [0];
    for (const dy of shifts) {
      for (const dx of shifts) {
        out.push({ x: cx - w / 2 + dx * box.w, y: cy - h / 2 + dy * box.h, w, h });
      }
    }
  }
  return out;
}

export type DistanceParts = { phash: number; dhash: number; card: number; layout: number; distance: number };

function distanceTo(index: ParsedIndex, i: number, q: QueryHashes): DistanceParts {
  const phash = hammingWords(q.artP[0], q.artP[1], index.artP[i * 2], index.artP[i * 2 + 1]);
  const dhash = hammingWords(q.artD[0], q.artD[1], index.artD[i * 2], index.artD[i * 2 + 1]);
  const card = hammingWords(q.cardD[0], q.cardD[1], index.cardD[i * 2], index.cardD[i * 2 + 1]);
  let l1 = 0;
  const off = i * 48;
  for (let k = 0; k < 48; k++) l1 += Math.abs(q.layout[k] - index.layout[off + k]);
  const layout = Math.min(1, l1 / 48 / LAYOUT_FULL);
  const distance =
    DISTANCE_WEIGHTS.artPhash * (phash / 64) +
    DISTANCE_WEIGHTS.artDhash * (dhash / 64) +
    DISTANCE_WEIGHTS.cardDhash * (card / 64) +
    DISTANCE_WEIGHTS.layout * layout;
  return { phash, dhash, card, layout, distance };
}

/** Ranks the whole index against one detected card; returns the top candidates. */
export function matchCard(img: RgbaImage, cardBox: Box, index: ParsedIndex, topK = TOP_K): CardCandidate[] {
  const queries = boxVariants(cardBox).map((b) => toQuery(computeCardHashes(img, b)));
  const best = new Float64Array(index.cards.length).fill(Infinity);
  const bestPhash = new Uint8Array(index.cards.length);
  for (const q of queries) {
    for (let i = 0; i < index.cards.length; i++) {
      const d = distanceTo(index, i, q);
      if (d.distance < best[i]) {
        best[i] = d.distance;
        bestPhash[i] = d.phash;
      }
    }
  }
  const order = Array.from(best.keys()).sort((a, b) => best[a] - best[b]).slice(0, topK);
  return order.map((i) => ({
    cardId: index.cards[i].cardId,
    name: index.cards[i].name,
    distance: Number(best[i].toFixed(4)),
    phashDistance: bestPhash[i],
  }));
}
