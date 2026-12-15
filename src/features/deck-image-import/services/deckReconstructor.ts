import type { ImportCardPreview } from "@/lib/decks/import-types";
import type { DeckFormat } from "@/lib/types/database";

import type { RecognitionStatus } from "../types/deckRecognition";
import { isBasicEnergy, MAX_COPIES } from "./quantityExtractor";

export const DECK_SIZE = 60;

/** One editable row in the review list. */
export type ReviewItem = {
  key: string;
  /** Detected grid cell, or null for a card added by hand. */
  cellIndex: number | null;
  card: ImportCardPreview | null;
  quantity: number | null;
  status: RecognitionStatus | "manual";
  /** The user has confirmed or edited this row. */
  reviewed: boolean;
};

export type DeckIssue =
  | { kind: "missing_card"; keys: string[] }
  | { kind: "missing_quantity"; keys: string[] }
  | { kind: "too_many_copies"; name: string; total: number; max: number; keys: string[] }
  | { kind: "duplicate"; cardId: string; name: string; keys: string[] }
  | { kind: "total"; total: number };

export type ReconstructedDeck = {
  name: string;
  format: DeckFormat;
  /** Same shape as the cards mode of POST /api/decks/from-list. */
  cards: { cardId: string; name: string; quantity: number }[];
  totalCards: number;
  issues: DeckIssue[];
  /** True when nothing blocks creation (total ≠ 60 alone does not block). */
  ready: boolean;
};

/**
 * Builds the deck from reviewed rows and lists everything that still needs
 * attention. Rows are never dropped silently: rows without a card or quantity
 * block creation until the user fixes or removes them.
 */
export function reconstructDeck(items: ReviewItem[], name: string, format: DeckFormat): ReconstructedDeck {
  const issues: DeckIssue[] = [];
  const missingCard = items.filter((i) => !i.card).map((i) => i.key);
  const missingQty = items.filter((i) => i.card && (i.quantity === null || i.quantity < 1)).map((i) => i.key);
  if (missingCard.length) issues.push({ kind: "missing_card", keys: missingCard });
  if (missingQty.length) issues.push({ kind: "missing_quantity", keys: missingQty });

  const byId = new Map<string, ReviewItem[]>();
  for (const item of items) {
    if (!item.card) continue;
    byId.set(item.card.id, [...(byId.get(item.card.id) ?? []), item]);
  }
  for (const [cardId, group] of byId) {
    if (group.length > 1) {
      issues.push({ kind: "duplicate", cardId, name: group[0].card!.name, keys: group.map((g) => g.key) });
    }
  }

  // The 4-copy rule counts by card name across printings.
  const byName = new Map<string, ReviewItem[]>();
  for (const item of items) {
    if (!item.card || !item.quantity) continue;
    const key = item.card.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), item]);
  }
  for (const group of byName.values()) {
    const cardName = group[0].card!.name;
    if (isBasicEnergy(cardName)) continue;
    const total = group.reduce((sum, g) => sum + (g.quantity ?? 0), 0);
    if (total > MAX_COPIES) {
      issues.push({ kind: "too_many_copies", name: cardName, total, max: MAX_COPIES, keys: group.map((g) => g.key) });
    }
  }

  const merged = new Map<string, { cardId: string; name: string; quantity: number }>();
  for (const item of items) {
    if (!item.card || !item.quantity) continue;
    const prev = merged.get(item.card.id);
    merged.set(item.card.id, {
      cardId: item.card.id,
      name: item.card.name,
      quantity: (prev?.quantity ?? 0) + item.quantity,
    });
  }
  const cards = [...merged.values()];
  const totalCards = cards.reduce((sum, c) => sum + c.quantity, 0);
  if (totalCards !== DECK_SIZE) issues.push({ kind: "total", total: totalCards });

  const ready = !missingCard.length && !missingQty.length && cards.length > 0;
  return { name, format, cards, totalCards, issues, ready };
}

/** Merges duplicate rows of the same card into the first one. */
export function mergeDuplicates(items: ReviewItem[], cardId: string): ReviewItem[] {
  const group = items.filter((i) => i.card?.id === cardId);
  if (group.length < 2) return items;
  const total = group.reduce((sum, g) => sum + (g.quantity ?? 0), 0);
  const keep = group[0].key;
  return items
    .filter((i) => i.card?.id !== cardId || i.key === keep)
    .map((i) => (i.key === keep ? { ...i, quantity: total || null, reviewed: true } : i));
}
