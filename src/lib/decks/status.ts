import type { DeckFormat } from "@/lib/types/database";

export const DECK_SIZE = 60;

export type DeckStatus = "draft" | "missing_cards" | "ready";

export type DeckSort =
  | "updated"
  | "name_asc"
  | "name_desc"
  | "most_complete"
  | "least_complete";

export type FormatFilter = DeckFormat | "all";
export type StatusFilter = DeckStatus | "all";

/** Minimal deck shape needed for ownership and status. */
export type DeckForStats = {
  id: string;
  name: string;
  format: DeckFormat;
  updated_at: string;
  card_count: number;
  card_quantities: { card_id: string; quantity: number }[];
};

export type DeckStats = {
  requiredCardCount: number;
  ownedCardCount: number;
  missingCardCount: number;
  deckListComplete: boolean;
  collectionComplete: boolean;
  status: DeckStatus;
  /** owned / required, or 0 when the list is empty. */
  completionRatio: number;
};

/**
 * Ownership is capped at each card's required quantity. Extra copies in the
 * collection do not inflate the owned count.
 */
export function calculateDeckStats(
  deck: Pick<DeckForStats, "card_count" | "card_quantities">,
  ownedMap: Map<string, number> | undefined,
): DeckStats {
  const requiredCardCount = deck.card_quantities.reduce(
    (sum, row) => sum + row.quantity,
    0,
  );
  // Prefer the summed quantities; fall back to card_count if quantities are empty.
  const required = requiredCardCount || deck.card_count;
  let ownedCardCount = 0;
  if (ownedMap) {
    for (const row of deck.card_quantities) {
      ownedCardCount += Math.min(ownedMap.get(row.card_id) ?? 0, row.quantity);
    }
  }
  const missingCardCount = Math.max(0, required - ownedCardCount);
  const deckListComplete = required >= DECK_SIZE;
  const collectionComplete = required > 0 && missingCardCount === 0;

  let status: DeckStatus;
  if (!deckListComplete) status = "draft";
  else if (!collectionComplete) status = "missing_cards";
  else status = "ready";

  return {
    requiredCardCount: required,
    ownedCardCount,
    missingCardCount,
    deckListComplete,
    collectionComplete,
    status,
    completionRatio: required > 0 ? ownedCardCount / required : 0,
  };
}

export function getDeckStatus(
  deck: Pick<DeckForStats, "card_count" | "card_quantities">,
  ownedMap: Map<string, number> | undefined,
): DeckStatus {
  return calculateDeckStats(deck, ownedMap).status;
}

export function ownershipLabel(stats: DeckStats): string {
  if (stats.requiredCardCount === 0) return "Empty";
  if (stats.collectionComplete) {
    return stats.deckListComplete ? "Complete" : "All owned";
  }
  return `${stats.missingCardCount} missing`;
}

export type DeckWithStats<T extends DeckForStats> = T & { stats: DeckStats };

export function withDeckStats<T extends DeckForStats>(
  decks: T[],
  ownedMap: Map<string, number> | undefined,
): DeckWithStats<T>[] {
  return decks.map((deck) => ({
    ...deck,
    stats: calculateDeckStats(deck, ownedMap),
  }));
}

/** Decks with a full 60-card list and every required copy owned. */
export function completedDecks<T extends DeckForStats>(
  decks: T[],
  ownedMap: Map<string, number> | undefined,
): T[] {
  if (!ownedMap) return [];
  return sortDecks(
    withDeckStats(decks, ownedMap).filter((deck) => deck.stats.status === "ready"),
    "name_asc",
  );
}

export function filterDecks<T extends DeckWithStats<DeckForStats>>(
  decks: T[],
  opts: {
    query?: string;
    format?: FormatFilter;
    status?: StatusFilter;
  },
): T[] {
  const needle = opts.query?.trim().toLowerCase() ?? "";
  const format = opts.format ?? "all";
  const status = opts.status ?? "all";
  return decks.filter((deck) => {
    if (format !== "all" && deck.format !== format) return false;
    if (status !== "all" && deck.stats.status !== status) return false;
    if (needle && !deck.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export function sortDecks<T extends DeckWithStats<DeckForStats>>(
  decks: T[],
  sort: DeckSort,
): T[] {
  const next = [...decks];
  next.sort((a, b) => {
    switch (sort) {
      case "name_asc":
        return a.name.localeCompare(b.name) || b.updated_at.localeCompare(a.updated_at);
      case "name_desc":
        return b.name.localeCompare(a.name) || b.updated_at.localeCompare(a.updated_at);
      case "most_complete": {
        const diff = b.stats.completionRatio - a.stats.completionRatio;
        if (diff !== 0) return diff;
        return b.updated_at.localeCompare(a.updated_at);
      }
      case "least_complete": {
        const diff = a.stats.completionRatio - b.stats.completionRatio;
        if (diff !== 0) return diff;
        return b.updated_at.localeCompare(a.updated_at);
      }
      case "updated":
      default:
        return b.updated_at.localeCompare(a.updated_at);
    }
  });
  return next;
}

export function countByStatus(
  decks: DeckWithStats<DeckForStats>[],
  format: FormatFilter = "all",
): Record<DeckStatus | "all", number> {
  const scoped = format === "all" ? decks : decks.filter((d) => d.format === format);
  const counts: Record<DeckStatus | "all", number> = {
    all: scoped.length,
    ready: 0,
    missing_cards: 0,
    draft: 0,
  };
  for (const deck of scoped) counts[deck.stats.status]++;
  return counts;
}

export function countByFormat(
  decks: DeckWithStats<DeckForStats>[],
  status: StatusFilter = "all",
): Record<FormatFilter, number> {
  const scoped = status === "all" ? decks : decks.filter((d) => d.stats.status === status);
  const counts: Record<FormatFilter, number> = {
    all: scoped.length,
    standard: 0,
    expanded: 0,
  };
  for (const deck of scoped) {
    if (deck.format === "standard" || deck.format === "expanded") counts[deck.format]++;
  }
  return counts;
}
