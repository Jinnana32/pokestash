import type { DeckCardWithCard } from "@/lib/types/database";

function sectionLabel(supertype: string) {
  if (supertype === "Pokémon" || supertype === "Pokemon") return "Pokémon";
  if (supertype === "Trainer") return "Trainer";
  return "Energy";
}

const SECTION_ORDER: Record<string, number> = {
  Pokémon: 0,
  Trainer: 1,
  Energy: 2,
};

/** Pokémon → Trainer → Energy, then by name. Used by the View Deck grid. */
export function sortDeckCardsForView(cards: DeckCardWithCard[]) {
  return [...cards].sort((a, b) => {
    const sa = SECTION_ORDER[sectionLabel(a.cards.supertype)] ?? 3;
    const sb = SECTION_ORDER[sectionLabel(b.cards.supertype)] ?? 3;
    if (sa !== sb) return sa - sb;
    return a.cards.name.localeCompare(b.cards.name);
  });
}

export function exportDecklistText(cards: DeckCardWithCard[]) {
  const groups: Record<string, DeckCardWithCard[]> = {
    Pokémon: [],
    Trainer: [],
    Energy: [],
  };

  for (const row of cards) {
    const key = sectionLabel(row.cards.supertype);
    groups[key].push(row);
  }

  const lines: string[] = [];
  for (const [label, rows] of Object.entries(groups)) {
    const count = rows.reduce((sum, r) => sum + r.quantity, 0);
    if (!count) continue;
    lines.push(`${label}: ${count}`);
    const sorted = [...rows].sort((a, b) =>
      a.cards.name.localeCompare(b.cards.name),
    );
    for (const row of sorted) {
      const code = row.cards.sets?.ptcgo_code || row.cards.set_id;
      lines.push(
        `${row.quantity} ${row.cards.name} ${code} ${row.cards.number}`,
      );
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export function deckCounts(cards: DeckCardWithCard[]) {
  const counts = { pokemon: 0, trainer: 0, energy: 0, total: 0 };
  for (const row of cards) {
    const st = row.cards.supertype;
    if (st === "Pokémon" || st === "Pokemon") counts.pokemon += row.quantity;
    else if (st === "Trainer") counts.trainer += row.quantity;
    else counts.energy += row.quantity;
    counts.total += row.quantity;
  }
  return counts;
}

export type MissingCard = {
  cardId: string;
  name: string;
  setLabel: string;
  number: string;
  needed: number;
  owned: number;
  imageSmall: string | null;
};

export function computeMissing(
  deckCards: DeckCardWithCard[],
  ownedMap: Map<string, number>,
): MissingCard[] {
  const missing: MissingCard[] = [];
  for (const row of deckCards) {
    const owned = ownedMap.get(row.card_id) ?? 0;
    if (owned < row.quantity) {
      missing.push({
        cardId: row.card_id,
        name: row.cards.name,
        setLabel: row.cards.sets?.ptcgo_code || row.cards.set_id,
        number: row.cards.number,
        needed: row.quantity - owned,
        owned,
        imageSmall: row.cards.image_small,
      });
    }
  }
  return missing.sort((a, b) => a.name.localeCompare(b.name));
}
