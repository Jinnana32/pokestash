import TCGdex, { Query } from "@tcgdex/sdk";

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

function imagePair(image?: string | null) {
  if (!image) return { small: null as string | null, large: null as string | null };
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
  const imgs = imagePair(brief.image);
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
    },
  };
}

function mapFullCard(card: FullCard, setDetails: FullSet | null): CatalogCard {
  const now = new Date().toISOString();
  const localId = String(card.localId);
  const imgs = imagePair(card.image);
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
    },
    _setUpsert: setUpsert,
    _cardUpsert: cardUpsert,
  };
}

export async function searchCards(
  q: string,
  options: {
    limit?: number;
    setId?: string;
  } = {},
): Promise<CardWithSet[]> {
  const trimmed = q.trim();
  const limit = Math.min(options.limit ?? 48, 100);
  if (!trimmed && !options.setId) return [];

  if (trimmed && /^[a-z0-9.]+-\S+$/i.test(trimmed)) {
    try {
      const one = await getCardById(trimmed);
      return one ? [one] : [];
    } catch {
      /* fall through */
    }
  }

  let query = Query.create().paginate(1, limit);
  if (trimmed) query = query.contains("name", trimmed);
  if (options.setId) query = query.equal("set.id", options.setId);

  try {
    const briefs = (await tcgdex.card.list(query)) as CardBrief[];
    let cards = briefs.map(briefToCard);
    if (options.setId) {
      cards = cards.filter((c) => c.set_id === options.setId);
    }
    return cards.slice(0, limit);
  } catch {
    // Fallback without set filter if equal('set.id') is unsupported
    if (options.setId && trimmed) {
      const briefs = (await tcgdex.card.list(
        Query.create().contains("name", trimmed).paginate(1, limit),
      )) as CardBrief[];
      return briefs
        .map(briefToCard)
        .filter((c) => c.set_id === options.setId)
        .slice(0, limit);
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
