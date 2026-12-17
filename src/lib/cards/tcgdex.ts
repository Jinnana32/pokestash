import TCGdex, { Query } from "@tcgdex/sdk";

import type {
  CardLabel,
  CardMechanic,
  CardTypeChip,
  CompareOp,
  SearchFilterPayload,
} from "@/lib/cards/filters";
import { RARITY_OPTIONS, SERIES_OPTIONS } from "@/lib/cards/filters";
import { limitlessImageUrls } from "@/lib/limitless/set-codes";
import type { CardWithSet, Json } from "@/lib/types/database";

const tcgdex = new TCGdex("en");

type CardBrief = {
  id: string;
  name: string;
  localId: string | number;
  image?: string;
};

type FullCard = {
  id: string;
  name: string;
  localId: string | number;
  rarity?: string;
  category?: string;
  illustrator?: string;
  hp?: number;
  types?: string[];
  stage?: string;
  suffix?: string;
  evolveFrom?: string;
  regulationMark?: string;
  legal?: { standard?: boolean; expanded?: boolean };
  image?: string;
  set: {
    id: string;
    name: string;
    logo?: string;
    symbol?: string;
    cardCount?: { official?: number; total?: number };
  };
  getImageURL?: (quality: string, extension: string) => string;
};

type FullSet = {
  id: string;
  name: string;
  serie?: { id?: string; name?: string } | string;
  releaseDate?: string;
  symbol?: string;
  logo?: string;
  tcgOnline?: string;
  cardCount?: { official?: number; total?: number };
};

export type CatalogCard = CardWithSet & {
  _setUpsert: {
    id: string;
    name: string;
    series: string | null;
    release_date: string | null;
    legalities: Json | null;
    symbol_url: string | null;
    logo_url: string | null;
    printed_total: number | null;
    total: number | null;
    ptcgo_code: string | null;
    updated_at: string;
  };
  _cardUpsert: {
    id: string;
    set_id: string;
    name: string;
    number: string;
    rarity: string | null;
    supertype: string;
    subtypes: string[] | null;
    types: string[] | null;
    regulation_mark: string | null;
    legalities: Json | null;
    artist: string | null;
    image_small: string | null;
    image_large: string | null;
    hp: string | null;
    evolves_from: string | null;
    updated_at: string;
  };
};

function normalizeSupertype(category?: string | null) {
  if (!category) return "Pokémon";
  const c = category.toLowerCase();
  if (c === "pokemon" || c === "pokémon") return "Pokémon";
  if (c === "trainer") return "Trainer";
  if (c === "energy") return "Energy";
  return category;
}

function setIdFromCardId(id: string, localId: string) {
  const suffix = `-${localId}`;
  if (id.endsWith(suffix)) return id.slice(0, -suffix.length);
  const idx = id.lastIndexOf("-");
  return idx > 0 ? id.slice(0, idx) : id;
}

function imagePair(image: string | null | undefined, setId: string, number: string) {
  if (!image) {
    return limitlessImageUrls(setId, number) ?? { small: null as string | null, large: null as string | null };
  }
  return {
    small: `${image}/low.webp`,
    large: `${image}/high.webp`,
  };
}

function assetUrl(base?: string | null) {
  if (!base) return null;
  return base.endsWith(".png") || base.endsWith(".webp") ? base : `${base}.png`;
}

function legalitiesFrom(legal?: { standard?: boolean; expanded?: boolean } | null) {
  if (!legal) return null;
  const out: Record<string, string> = { unlimited: "Legal" };
  if (legal.standard) out.standard = "Legal";
  if (legal.expanded) out.expanded = "Legal";
  return out;
}

function briefToCard(brief: CardBrief): CardWithSet {
  const localId = String(brief.localId);
  const setId = setIdFromCardId(brief.id, localId);
  const imgs = imagePair(brief.image, setId, localId);
  return {
    id: brief.id,
    set_id: setId,
    name: brief.name,
    number: localId,
    rarity: null,
    supertype: "Pokémon",
    subtypes: null,
    types: null,
    regulation_mark: null,
    legalities: null,
    artist: null,
    image_small: imgs.small,
    image_large: imgs.large,
    hp: null,
    evolves_from: null,
    updated_at: new Date().toISOString(),
    sets: {
      id: setId,
      name: setId,
      series: null,
      symbol_url: null,
      ptcgo_code: setId,
      release_date: null,
    },
  };
}

function mapFullCard(card: FullCard, setDetails: FullSet | null): CatalogCard {
  const now = new Date().toISOString();
  const localId = String(card.localId);
  const imgs = imagePair(card.image, card.set.id, localId);
  const series =
    setDetails?.serie && typeof setDetails.serie === "object"
      ? (setDetails.serie.name ?? null)
      : null;
  const subtypes: string[] = [];
  if (card.stage) subtypes.push(String(card.stage));
  if (card.suffix) subtypes.push(String(card.suffix));

  const setUpsert = {
    id: card.set.id,
    name: card.set.name,
    series,
    release_date: setDetails?.releaseDate ?? null,
    legalities: null as Json | null,
    symbol_url: assetUrl(card.set.symbol ?? setDetails?.symbol),
    logo_url: assetUrl(card.set.logo ?? setDetails?.logo),
    printed_total: card.set.cardCount?.official ?? setDetails?.cardCount?.official ?? null,
    total: card.set.cardCount?.total ?? setDetails?.cardCount?.total ?? null,
    ptcgo_code: setDetails?.tcgOnline ?? card.set.id,
    updated_at: now,
  };

  const cardUpsert = {
    id: card.id,
    set_id: card.set.id,
    name: card.name,
    number: localId,
    rarity: card.rarity ?? null,
    supertype: normalizeSupertype(card.category),
    subtypes: subtypes.length ? subtypes : null,
    types: card.types ?? null,
    regulation_mark: card.regulationMark ?? null,
    legalities: legalitiesFrom(card.legal),
    artist: card.illustrator ?? null,
    image_small: imgs.small,
    image_large: imgs.large,
    hp: card.hp != null ? String(card.hp) : null,
    evolves_from: card.evolveFrom ?? null,
    updated_at: now,
  };

  return {
    ...cardUpsert,
    sets: {
      id: setUpsert.id,
      name: setUpsert.name,
      series: setUpsert.series,
      symbol_url: setUpsert.symbol_url,
      ptcgo_code: setUpsert.ptcgo_code,
      release_date: setUpsert.release_date,
    },
    _setUpsert: setUpsert,
    _cardUpsert: cardUpsert,
  };
}

type QueryBranch = (q: ReturnType<typeof Query.create>) => ReturnType<
  typeof Query.create
>;

function applyCompare(
  query: ReturnType<typeof Query.create>,
  field: string,
  op: CompareOp,
  value: number,
) {
  if (op === "gte") return query.greaterOrEqualThan(field, value);
  if (op === "lte") return query.lesserOrEqualThan(field, value);
  return query.equal(field, String(value));
}

function cardTypeBranches(chips: CardTypeChip[]): QueryBranch[] {
  if (!chips.length) return [(q) => q];
  return chips.map((chip) => {
    switch (chip) {
      case "Pokémon":
        return (q) => q.equal("category", "Pokemon");
      case "Trainer":
        return (q) => q.equal("category", "Trainer");
      case "Energy":
        return (q) => q.equal("category", "Energy");
      case "Item":
      case "Supporter":
      case "Stadium":
      case "Tool":
        return (q) => q.equal("trainerType", chip);
      case "Basic Energy":
        return (q) => q.equal("energyType", "Normal");
      case "Special Energy":
        return (q) => q.equal("energyType", "Special");
      default:
        return (q) => q;
    }
  });
}

function mechanicBranches(mechanics: CardMechanic[]): QueryBranch[] {
  if (!mechanics.length) return [(q) => q];
  const branches: QueryBranch[] = [];
  for (const m of mechanics) {
    if (m === "ex") {
      branches.push((q) => q.equal("suffix", "ex"));
      branches.push((q) => q.equal("suffix", "EX"));
    } else if (m === "V") {
      branches.push((q) => q.equal("suffix", "V"));
    } else if (m === "Radiant") {
      branches.push((q) => q.equal("rarity", "Radiant Rare"));
    } else if (m === "ACE SPEC") {
      branches.push((q) => q.equal("rarity", "ACE SPEC Rare"));
    }
  }
  return branches.length ? branches : [(q) => q];
}

function labelBranches(labels: CardLabel[]): QueryBranch[] {
  if (!labels.length) return [(q) => q];
  return labels.map((label) => (q) => q.contains("name", label));
}

function rarityBranches(rarityIds: string[]): QueryBranch[] {
  if (!rarityIds.length) return [(q) => q];
  const values = rarityIds.flatMap(
    (id) => RARITY_OPTIONS.find((r) => r.id === id)?.values ?? [id],
  );
  return values.map((v) => (q) => q.equal("rarity", v));
}

function orFieldBranches(field: string, values: string[]): QueryBranch[] {
  if (!values.length) return [(q) => q];
  return values.map((v) => (q) => q.equal(field, v));
}

function combineBranches(groups: QueryBranch[][]): QueryBranch[] {
  let acc: QueryBranch[] = [(q) => q];
  for (const group of groups) {
    if (group.length <= 1) {
      const only = group[0] ?? ((q) => q);
      acc = acc.map((prev) => (q) => only(prev(q)));
      continue;
    }
    const next: QueryBranch[] = [];
    for (const prev of acc) {
      for (const branch of group) {
        next.push((q) => branch(prev(q)));
        if (next.length >= 12) break;
      }
      if (next.length >= 12) break;
    }
    acc = next;
  }
  return acc;
}

const seriesSetCache = new Map<string, string[]>();

async function setIdsForSeries(serieIds: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const serieId of serieIds) {
    let sets = seriesSetCache.get(serieId);
    if (!sets) {
      try {
        const serie = (await tcgdex.serie.get(serieId)) as {
          sets?: Array<{ id: string }>;
        } | null;
        sets = (serie?.sets ?? []).map((s) => s.id);
        seriesSetCache.set(serieId, sets);
      } catch {
        sets = [];
        seriesSetCache.set(serieId, sets);
      }
    }
    for (const id of sets) out.add(id);
  }
  return out;
}

function resolveSerieIds(seriesChipIds: string[]): string[] {
  return seriesChipIds.flatMap(
    (id) => SERIES_OPTIONS.find((s) => s.id === id)?.serieIds ?? [id],
  );
}

function uniqueBriefs(briefs: CardBrief[]): CardBrief[] {
  const seen = new Set<string>();
  const out: CardBrief[] = [];
  for (const b of briefs) {
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    out.push(b);
  }
  return out;
}

export async function searchCards(
  q: string,
  options: {
    limit?: number;
    setId?: string;
    filters?: SearchFilterPayload;
  } = {},
): Promise<CardWithSet[]> {
  const trimmed = q.trim();
  const limit = Math.min(options.limit ?? 48, 100);
  const filters = options.filters ?? {};
  const setId =
    options.setId ||
    (typeof filters.setId === "string" ? filters.setId : undefined) ||
    undefined;

  const hasFilters = Object.keys(filters).length > 0 || Boolean(setId);
  if (!trimmed && !hasFilters) return [];

  if (trimmed && /^[a-z0-9.]+-\S+$/i.test(trimmed)) {
    try {
      const one = await getCardById(trimmed);
      return one ? [one] : [];
    } catch {
      /* fall through */
    }
  }

  const cardTypes = (filters.cardTypes as CardTypeChip[] | undefined) ?? [];
  const mechanics = (filters.mechanics as CardMechanic[] | undefined) ?? [];
  const labels = (filters.labels as CardLabel[] | undefined) ?? [];
  const types = (filters.types as string[] | undefined) ?? [];
  const stages = (filters.stages as string[] | undefined) ?? [];
  const rarities = (filters.rarities as string[] | undefined) ?? [];
  const seriesIds = (filters.seriesIds as string[] | undefined) ?? [];
  const artist =
    typeof filters.artist === "string" ? filters.artist.trim() : "";
  const regulationMark =
    typeof filters.regulationMark === "string"
      ? filters.regulationMark.trim()
      : "";
  const hp =
    typeof filters.hp === "number" && Number.isFinite(filters.hp)
      ? filters.hp
      : undefined;
  const hpOp = (filters.hpOp as CompareOp | undefined) ?? "eq";
  const retreat =
    typeof filters.retreat === "number" && Number.isFinite(filters.retreat)
      ? filters.retreat
      : undefined;
  const retreatOp = (filters.retreatOp as CompareOp | undefined) ?? "eq";

  const serieIds = resolveSerieIds(seriesIds);
  const seriesSetIds =
    serieIds.length > 0 ? await setIdsForSeries(serieIds) : null;

  const baseApply: QueryBranch = (query) => {
    let qy = query;
    if (trimmed) qy = qy.contains("name", trimmed);
    if (setId) qy = qy.equal("set.id", setId);
    if (artist) qy = qy.contains("illustrator", artist);
    if (regulationMark) qy = qy.equal("regulationMark", regulationMark);
    if (hp != null) qy = applyCompare(qy, "hp", hpOp, hp);
    if (retreat != null) qy = applyCompare(qy, "retreat", retreatOp, retreat);
    return qy;
  };

  const branches = combineBranches([
    [baseApply],
    cardTypeBranches(cardTypes),
    mechanicBranches(mechanics),
    labelBranches(labels),
    orFieldBranches("types", types),
    orFieldBranches("stage", stages),
    rarityBranches(rarities),
  ]);

  const seriesSetList =
    !setId && seriesSetIds && seriesSetIds.size > 0
      ? Array.from(seriesSetIds).slice(0, 10)
      : [];

  const setScopedBranches: QueryBranch[] =
    seriesSetList.length > 0
      ? seriesSetList.map(
          (sid) => (q) => q.equal("set.id", sid),
        )
      : [(q) => q];

  const allBranches = combineBranches([branches, setScopedBranches]).slice(
    0,
    16,
  );

  const perBranch = Math.max(
    Math.ceil(limit / Math.max(allBranches.length, 1)),
    8,
  );

  try {
    const chunks = await Promise.all(
      allBranches.map(async (branch) => {
        const query = branch(Query.create()).paginate(1, perBranch);
        return (await tcgdex.card.list(query)) as CardBrief[];
      }),
    );

    const briefs = uniqueBriefs(chunks.flat());
    let cards = briefs.map(briefToCard);

    if (setId) {
      cards = cards.filter((c) => c.set_id === setId);
    }
    if (seriesSetIds && seriesSetIds.size > 0) {
      cards = cards.filter((c) => seriesSetIds.has(c.set_id));
    }

    const format =
      filters.format === "standard" || filters.format === "expanded"
        ? filters.format
        : null;

    if (format) {
      const hydrated: CardWithSet[] = [];
      for (const brief of cards.slice(0, Math.min(cards.length, 40))) {
        try {
          const full = await getCardById(brief.id);
          if (!full) continue;
          const legal = full.legalities as Record<string, string> | null;
          if (legal?.[format] === "Legal") hydrated.push(full);
          if (hydrated.length >= limit) break;
        } catch {
          /* skip */
        }
      }
      return hydrated;
    }

    return cards.slice(0, limit);
  } catch {
    if ((setId || seriesSetIds) && trimmed) {
      const briefs = (await tcgdex.card.list(
        Query.create().contains("name", trimmed).paginate(1, limit * 2),
      )) as CardBrief[];
      let cards = briefs.map(briefToCard);
      if (setId) cards = cards.filter((c) => c.set_id === setId);
      if (seriesSetIds && seriesSetIds.size > 0) {
        cards = cards.filter((c) => seriesSetIds.has(c.set_id));
      }
      return cards.slice(0, limit);
    }
    throw new Error("TCGdex search failed");
  }
}

export async function getCardById(id: string): Promise<CatalogCard | null> {
  const card = (await tcgdex.card.get(id)) as FullCard | null;
  if (!card) return null;

  let setDetails: FullSet | null = null;
  try {
    setDetails = (await tcgdex.set.get(card.set.id)) as FullSet;
  } catch {
    setDetails = null;
  }

  return mapFullCard(card, setDetails);
}

export async function resolveCardForImport(input: {
  cardId?: string;
  setId?: string;
  number?: string;
  name?: string;
}): Promise<CatalogCard | null> {
  if (input.cardId) {
    try {
      return await getCardById(input.cardId);
    } catch {
      return null;
    }
  }

  if (input.setId && input.number) {
    const candidates = [
      `${input.setId}-${input.number}`,
      `${input.setId}-${input.number.replace(/^0+/, "") || "0"}`,
    ];
    for (const id of [...new Set(candidates)]) {
      try {
        const card = await getCardById(id);
        if (card) return card;
      } catch {
        /* try next */
      }
    }
  }

  if (input.name) {
    const results = await searchCards(input.name, {
      limit: 15,
      setId: input.setId,
    });
    if (results.length === 0) return null;

    const preferExact = results.filter(
      (c) => c.name.toLowerCase() === input.name!.toLowerCase(),
    );
    const pool = preferExact.length ? preferExact : results;

    if (input.number) {
      const byNumber = pool.find((c) => c.number === input.number);
      if (byNumber) return getCardById(byNumber.id);
    }

    if (pool.length === 1) return getCardById(pool[0].id);
  }

  return null;
}

export async function listSets(limit = 250) {
  const sets = (await tcgdex.set.list(
    Query.create().paginate(1, limit),
  )) as Array<{ id: string; name: string }>;
  return sets
    .map((s) => ({ id: s.id, name: s.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
