export type CompareOp = "eq" | "gte" | "lte";

export type CardMechanic = "ex" | "V" | "Radiant" | "ACE SPEC";
export type CardLabel = "Mega" | "Tera" | "Ancient" | "Future";

/** UI chip ids for card type (maps to category / trainerType / energyType). */
export type CardTypeChip =
  | "Pokémon"
  | "Trainer"
  | "Energy"
  | "Item"
  | "Supporter"
  | "Stadium"
  | "Tool"
  | "Basic Energy"
  | "Special Energy";

export type CardFilters = {
  cardTypes: CardTypeChip[];
  mechanics: CardMechanic[];
  labels: CardLabel[];
  types: string[];
  stages: string[];
  hpOp: CompareOp;
  hp: string;
  retreatOp: CompareOp;
  retreat: string;
  setId: string;
  seriesIds: string[];
  artist: string;
  rarities: string[];
  format: "all" | "standard" | "expanded";
  regulationMark: string;
};

export const EMPTY_CARD_FILTERS: CardFilters = {
  cardTypes: [],
  mechanics: [],
  labels: [],
  types: [],
  stages: [],
  hpOp: "eq",
  hp: "",
  retreatOp: "eq",
  retreat: "",
  setId: "",
  seriesIds: [],
  artist: "",
  rarities: [],
  format: "all",
  regulationMark: "",
};

export const CARD_TYPE_OPTIONS: CardTypeChip[] = [
  "Pokémon",
  "Trainer",
  "Energy",
  "Item",
  "Supporter",
  "Stadium",
  "Tool",
  "Basic Energy",
  "Special Energy",
];

export const MECHANIC_OPTIONS: CardMechanic[] = [
  "ex",
  "V",
  "Radiant",
  "ACE SPEC",
];

export const LABEL_OPTIONS: CardLabel[] = [
  "Mega",
  "Tera",
  "Ancient",
  "Future",
];

export const TYPE_OPTIONS = [
  "Grass",
  "Fire",
  "Water",
  "Lightning",
  "Psychic",
  "Fighting",
  "Darkness",
  "Metal",
  "Fairy",
  "Dragon",
  "Colorless",
] as const;

export const STAGE_OPTIONS = ["Basic", "Stage 1", "Stage 2"] as const;

/** Display label → TCGdex rarity string(s). */
export const RARITY_OPTIONS: { id: string; values: string[] }[] = [
  { id: "Common", values: ["Common"] },
  { id: "Uncommon", values: ["Uncommon"] },
  { id: "Rare", values: ["Rare", "Rare Holo", "Holo Rare"] },
  { id: "Double Rare", values: ["Double rare"] },
  { id: "Ultra Rare", values: ["Holo Rare V", "Holo Rare VMAX", "Holo Rare VSTAR"] },
  { id: "Secret Rare", values: ["Secret Rare", "Hyper rare"] },
  { id: "Art Rare", values: ["Illustration rare"] },
  { id: "Special Art Rare", values: ["Special illustration rare"] },
  { id: "ACE SPEC", values: ["ACE SPEC Rare"] },
  { id: "Radiant", values: ["Radiant Rare"] },
];

/** Era chips → TCGdex serie ids. */
export const SERIES_OPTIONS: { id: string; label: string; serieIds: string[] }[] =
  [
    { id: "me", label: "Mega", serieIds: ["me"] },
    { id: "sv", label: "Scarlet & Violet", serieIds: ["sv"] },
    { id: "swsh", label: "Sword & Shield", serieIds: ["swsh"] },
    { id: "sm", label: "Sun & Moon", serieIds: ["sm"] },
    { id: "xy", label: "XY", serieIds: ["xy"] },
    { id: "bw", label: "Black & White", serieIds: ["bw"] },
    { id: "hgss", label: "HeartGold & SoulSilver", serieIds: ["hgss"] },
    {
      id: "dp",
      label: "Diamond & Pearl / Platinum",
      serieIds: ["dp", "pl"],
    },
    { id: "ex", label: "EX", serieIds: ["ex"] },
    {
      id: "wotc",
      label: "WotC Era",
      serieIds: ["base", "gym", "neo", "lc", "ecard"],
    },
  ];

export const COMPARE_OPS: { id: CompareOp; label: string }[] = [
  { id: "eq", label: "=" },
  { id: "gte", label: "≥" },
  { id: "lte", label: "≤" },
];

export function countActiveFilters(filters: CardFilters): number {
  let n = 0;
  if (filters.cardTypes.length) n += 1;
  if (filters.mechanics.length) n += 1;
  if (filters.labels.length) n += 1;
  if (filters.types.length) n += 1;
  if (filters.stages.length) n += 1;
  if (filters.hp.trim()) n += 1;
  if (filters.retreat.trim()) n += 1;
  if (filters.setId.trim()) n += 1;
  if (filters.seriesIds.length) n += 1;
  if (filters.artist.trim()) n += 1;
  if (filters.rarities.length) n += 1;
  if (filters.format !== "all") n += 1;
  if (filters.regulationMark.trim()) n += 1;
  return n;
}

export function hasActiveFilters(filters: CardFilters): boolean {
  return countActiveFilters(filters) > 0;
}

export function toggleInList<T extends string>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

/** Serialize filters for API / query keys (omit empty defaults). */
export function filtersToQuery(filters: CardFilters): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (filters.cardTypes.length) out.cardTypes = filters.cardTypes;
  if (filters.mechanics.length) out.mechanics = filters.mechanics;
  if (filters.labels.length) out.labels = filters.labels;
  if (filters.types.length) out.types = filters.types;
  if (filters.stages.length) out.stages = filters.stages;
  if (filters.hp.trim()) {
    out.hpOp = filters.hpOp;
    out.hp = Number(filters.hp);
  }
  if (filters.retreat.trim()) {
    out.retreatOp = filters.retreatOp;
    out.retreat = Number(filters.retreat);
  }
  if (filters.setId.trim()) out.setId = filters.setId.trim();
  if (filters.seriesIds.length) out.seriesIds = filters.seriesIds;
  if (filters.artist.trim()) out.artist = filters.artist.trim();
  if (filters.rarities.length) out.rarities = filters.rarities;
  if (filters.format !== "all") out.format = filters.format;
  if (filters.regulationMark.trim()) {
    out.regulationMark = filters.regulationMark.trim().toUpperCase();
  }
  return out;
}

export type SearchFilterPayload = ReturnType<typeof filtersToQuery>;

type FilterableCard = {
  id: string;
  set_id: string;
  name: string;
  rarity: string | null;
  supertype: string;
  subtypes: string[] | null;
  types: string[] | null;
  regulation_mark: string | null;
  legalities: unknown;
  artist: string | null;
  hp: string | null;
  sets?: { series?: string | null; name?: string | null } | null;
};

function compareNumber(actual: number, op: CompareOp, expected: number) {
  if (op === "gte") return actual >= expected;
  if (op === "lte") return actual <= expected;
  return actual === expected;
}

function matchesCardType(card: FilterableCard, chips: CardTypeChip[]): boolean {
  if (!chips.length) return true;
  const subtypes = (card.subtypes ?? []).map((s) => s.toLowerCase());
  const superType = card.supertype.toLowerCase();

  return chips.some((chip) => {
    switch (chip) {
      case "Pokémon":
        return superType === "pokémon" || superType === "pokemon";
      case "Trainer":
        return superType === "trainer";
      case "Energy":
        return superType === "energy";
      case "Item":
      case "Supporter":
      case "Stadium":
      case "Tool":
        return subtypes.includes(chip.toLowerCase());
      case "Basic Energy":
        return (
          superType === "energy" &&
          (subtypes.includes("basic") || subtypes.length === 0)
        );
      case "Special Energy":
        return superType === "energy" && subtypes.includes("special");
      default:
        return false;
    }
  });
}

function matchesMechanic(
  card: FilterableCard,
  mechanics: CardMechanic[],
): boolean {
  if (!mechanics.length) return true;
  const subtypes = (card.subtypes ?? []).map((s) => s.toLowerCase());
  const rarity = (card.rarity ?? "").toLowerCase();
  const name = card.name.toLowerCase();

  return mechanics.some((m) => {
    if (m === "ex") {
      return (
        subtypes.includes("ex") ||
        name.includes(" ex") ||
        /\bex\b/i.test(card.name)
      );
    }
    if (m === "V") {
      return subtypes.includes("v") || /\sV(MAX|STAR)?$/.test(card.name);
    }
    if (m === "Radiant") {
      return rarity.includes("radiant") || name.startsWith("radiant ");
    }
    if (m === "ACE SPEC") {
      return rarity.includes("ace spec");
    }
    return false;
  });
}

function matchesSeries(
  card: FilterableCard,
  seriesIds: string[],
): boolean {
  if (!seriesIds.length) return true;
  const seriesName = (card.sets?.series ?? "").toLowerCase();
  const setId = card.set_id.toLowerCase();

  return seriesIds.some((chipId) => {
    const opt = SERIES_OPTIONS.find((s) => s.id === chipId);
    if (!opt) return false;
    const label = opt.label.toLowerCase();
    if (seriesName && (seriesName === label || seriesName.includes(label))) {
      return true;
    }
    return opt.serieIds.some(
      (sid) => setId === sid || setId.startsWith(`${sid}`),
    );
  });
}

/** Client-side match for owned/catalog cards already in memory. */
export function cardMatchesFilters(
  card: FilterableCard | null | undefined,
  filters: CardFilters,
): boolean {
  if (!card) return false;
  if (!hasActiveFilters(filters)) return true;

  if (!matchesCardType(card, filters.cardTypes)) return false;
  if (!matchesMechanic(card, filters.mechanics)) return false;

  if (filters.labels.length) {
    const name = card.name.toLowerCase();
    if (!filters.labels.some((label) => name.includes(label.toLowerCase()))) {
      return false;
    }
  }

  if (filters.types.length) {
    const types = card.types ?? [];
    if (!filters.types.some((t) => types.includes(t))) return false;
  }

  if (filters.stages.length) {
    const subtypes = card.subtypes ?? [];
    if (!filters.stages.some((s) => subtypes.includes(s))) return false;
  }

  if (filters.hp.trim()) {
    const hp = Number(card.hp);
    const expected = Number(filters.hp);
    if (!Number.isFinite(hp) || !Number.isFinite(expected)) return false;
    if (!compareNumber(hp, filters.hpOp, expected)) return false;
  }

  // Retreat is not stored on local cards — skip when filtering in-memory.

  if (filters.setId.trim()) {
    const q = filters.setId.trim().toLowerCase();
    const setName = (card.sets?.name ?? "").toLowerCase();
    if (
      card.set_id.toLowerCase() !== q &&
      !card.set_id.toLowerCase().includes(q) &&
      !setName.includes(q)
    ) {
      return false;
    }
  }

  if (!matchesSeries(card, filters.seriesIds)) return false;

  if (filters.artist.trim()) {
    const artist = (card.artist ?? "").toLowerCase();
    if (!artist.includes(filters.artist.trim().toLowerCase())) return false;
  }

  if (filters.rarities.length) {
    const rarity = card.rarity ?? "";
    const allowed = new Set(
      filters.rarities.flatMap(
        (id) => RARITY_OPTIONS.find((r) => r.id === id)?.values ?? [id],
      ),
    );
    if (![...allowed].some((v) => v.toLowerCase() === rarity.toLowerCase())) {
      return false;
    }
  }

  if (filters.format !== "all") {
    const legal = card.legalities as Record<string, string> | null;
    if (legal?.[filters.format] !== "Legal") return false;
  }

  if (filters.regulationMark.trim()) {
    const mark = (card.regulation_mark ?? "").toUpperCase();
    if (mark !== filters.regulationMark.trim().toUpperCase()) return false;
  }

  return true;
}
