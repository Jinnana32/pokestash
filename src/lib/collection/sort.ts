import type { CollectionItemWithCard } from "@/lib/types/database";

export const COLLECTION_SORT_KEYS = [
  "updated",
  "type",
  "block",
  "expansion",
  "name",
  "number",
  "quantity",
  "rarity",
  "pokemonType",
] as const;

export type CollectionSortKey = (typeof COLLECTION_SORT_KEYS)[number];

export const COLLECTION_SORT_LABELS: Record<CollectionSortKey, string> = {
  updated: "Recently added",
  type: "Card type",
  block: "Card block",
  expansion: "Expansion",
  name: "Name",
  number: "Collector number",
  quantity: "Quantity",
  rarity: "Rarity",
  pokemonType: "Pokémon type",
};

/** Pokémon → Item → Tool → Supporter → Stadium → Energy. */
const TYPE_RANK: Record<string, number> = {
  pokemon: 0,
  item: 1,
  tool: 2,
  supporter: 3,
  stadium: 4,
  energy: 5,
  trainer: 6,
};

const POKEMON_TYPE_RANK: Record<string, number> = {
  grass: 0,
  fire: 1,
  water: 2,
  lightning: 3,
  psychic: 4,
  fighting: 5,
  darkness: 6,
  metal: 7,
  fairy: 8,
  dragon: 9,
  colorless: 10,
};

function isPokemon(supertype: string) {
  return /pok[eé]mon/i.test(supertype);
}

function typeRank(card: CollectionItemWithCard["cards"] | null | undefined) {
  if (!card) return 99;
  const superType = card.supertype.toLowerCase();
  if (isPokemon(card.supertype)) return TYPE_RANK.pokemon;
  if (superType === "energy") return TYPE_RANK.energy;
  const subtypes = (card.subtypes ?? []).map((s) => s.toLowerCase());
  if (subtypes.some((s) => s.includes("item"))) return TYPE_RANK.item;
  if (subtypes.some((s) => s.includes("tool"))) return TYPE_RANK.tool;
  if (subtypes.some((s) => s.includes("supporter"))) return TYPE_RANK.supporter;
  if (subtypes.some((s) => s.includes("stadium"))) return TYPE_RANK.stadium;
  if (superType === "trainer") return TYPE_RANK.trainer;
  return 98;
}

/** H, I, K (and other letters) in alphabet order; unmarked last. */
function blockRank(mark: string | null | undefined) {
  const letter = mark?.trim().toUpperCase();
  if (!letter) return 1000;
  const code = letter.charCodeAt(0);
  if (code >= 65 && code <= 90) return code - 65;
  return 900;
}

function collectorNumber(num: string | undefined) {
  const match = (num ?? "").match(/\d+/);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

function pokemonTypeRank(card: CollectionItemWithCard["cards"] | null | undefined) {
  const first = card?.types?.[0]?.toLowerCase();
  if (!first) return 99;
  return POKEMON_TYPE_RANK[first] ?? 50;
}

function compareKey(
  a: CollectionItemWithCard,
  b: CollectionItemWithCard,
  key: CollectionSortKey,
) {
  const ca = a.cards;
  const cb = b.cards;
  switch (key) {
    case "updated":
      return b.updated_at.localeCompare(a.updated_at);
    case "type":
      return typeRank(ca) - typeRank(cb);
    case "block":
      return blockRank(ca?.regulation_mark) - blockRank(cb?.regulation_mark);
    case "expansion": {
      const da = ca?.sets?.release_date ?? "";
      const db = cb?.sets?.release_date ?? "";
      const byDate = db.localeCompare(da);
      if (byDate !== 0) return byDate;
      return (ca?.sets?.name ?? ca?.set_id ?? "").localeCompare(
        cb?.sets?.name ?? cb?.set_id ?? "",
      );
    }
    case "name":
      return (ca?.name ?? "").localeCompare(cb?.name ?? "", undefined, {
        sensitivity: "base",
      });
    case "number": {
      const byNum = collectorNumber(ca?.number) - collectorNumber(cb?.number);
      if (byNum !== 0) return byNum;
      return (ca?.number ?? "").localeCompare(cb?.number ?? "");
    }
    case "quantity":
      return b.quantity - a.quantity;
    case "rarity":
      return (ca?.rarity ?? "zzz").localeCompare(cb?.rarity ?? "zzz", undefined, {
        sensitivity: "base",
      });
    case "pokemonType":
      return pokemonTypeRank(ca) - pokemonTypeRank(cb);
    default:
      return 0;
  }
}

export function sortNeedsFullLoad(keys: CollectionSortKey[]) {
  return keys.some((key) => key !== "updated");
}

export function sortCollectionItems(
  items: CollectionItemWithCard[],
  keys: CollectionSortKey[],
) {
  const active = keys.filter(Boolean);
  if (!active.length) return items;
  return [...items].sort((a, b) => {
    for (const key of active) {
      const diff = compareKey(a, b, key);
      if (diff !== 0) return diff;
    }
    const byName = (a.cards?.name ?? "").localeCompare(b.cards?.name ?? "");
    if (byName !== 0) return byName;
    return a.id.localeCompare(b.id);
  });
}
