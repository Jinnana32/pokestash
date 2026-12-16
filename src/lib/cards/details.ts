import { tcgLiveCode } from "@/lib/limitless/set-codes";

const DETAILS_REVALIDATE = 60 * 60;
const MAX_PRINTS = 16;
const MAX_JP_PRINTS = 12;

export type CardAttack = {
  name: string;
  cost: string[];
  damage: string | null;
  effect: string | null;
};

export type CardAbility = {
  type: string;
  name: string;
  effect: string;
};

export type CardPrintPrice = {
  id: string;
  name: string;
  setName: string;
  setCode: string;
  number: string;
  rarity: string | null;
  imageSmall: string | null;
  usd: number | null;
  eur: number | null;
};

export type JapanesePrint = {
  id: string;
  name: string;
  setName: string;
  setCode: string;
  number: string;
  rarity: string | null;
  imageSmall: string | null;
  usd: number | null;
  eur: number | null;
};

export type CardDetails = {
  id: string;
  name: string;
  category: string;
  stage: string | null;
  suffix: string | null;
  evolveFrom: string | null;
  hp: string | null;
  types: string[];
  trainerType: string | null;
  energyType: string | null;
  effect: string | null;
  description: string | null;
  abilities: CardAbility[];
  attacks: CardAttack[];
  weaknesses: { type: string; value: string }[];
  resistances: { type: string; value: string }[];
  retreat: number | null;
  illustrator: string | null;
  rarity: string | null;
  regulationMark: string | null;
  legal: { standard: boolean; expanded: boolean };
  setName: string;
  setCode: string;
  number: string;
  imageLarge: string | null;
  prints: CardPrintPrice[];
  japanesePrints: JapanesePrint[];
};

type RawCard = {
  id: string;
  name: string;
  localId?: string | number;
  category?: string;
  stage?: string;
  suffix?: string;
  evolveFrom?: string;
  hp?: number;
  types?: string[];
  trainerType?: string;
  energyType?: string;
  effect?: string;
  description?: string;
  abilities?: { type?: string; name?: string; effect?: string }[];
  attacks?: { cost?: string[]; name?: string; effect?: string; damage?: string | number }[];
  weaknesses?: { type?: string; value?: string }[];
  resistances?: { type?: string; value?: string }[];
  retreat?: number;
  illustrator?: string;
  rarity?: string;
  regulationMark?: string;
  legal?: { standard?: boolean; expanded?: boolean };
  image?: string;
  dexId?: number[];
  set?: { id?: string; name?: string; tcgOnline?: string };
  pricing?: {
    cardmarket?: { trend?: number | null; avg?: number | null };
    tcgplayer?: Record<string, unknown>;
  };
};

type RawBrief = {
  id: string;
  name: string;
  localId?: string | number;
  image?: string;
};

type RawSet = {
  id: string;
  name: string;
  abbreviation?: { official?: string };
  tcgOnline?: string;
};

const FORM_TOKENS = ["vmax", "vstar", "vunion", "ex", "gx", "break", "lv.x", "v"] as const;

async function fetchTcgdex<T>(path: string, lang = "en"): Promise<T> {
  const res = await fetch(`https://api.tcgdex.net/v2/${lang}/${path}`, {
    headers: { Accept: "application/json" },
    next: { revalidate: DETAILS_REVALIDATE },
  });
  if (!res.ok) throw new Error(`Card data request failed (${res.status})`);
  return res.json() as Promise<T>;
}

function imageUrl(base: string | undefined, quality: "low" | "high") {
  if (!base) return null;
  return `${base}/${quality}.webp`;
}

function usdPrice(pricing: RawCard["pricing"]) {
  const player = pricing?.tcgplayer;
  if (!player) return null;
  for (const key of ["holofoil", "normal", "reverse-holofoil", "1st-edition-holofoil"]) {
    const variant = player[key];
    if (!variant || typeof variant !== "object") continue;
    const prices = variant as { marketPrice?: number | null; midPrice?: number | null };
    const value = prices.marketPrice ?? prices.midPrice;
    if (typeof value === "number") return value;
  }
  return null;
}

function eurPrice(pricing: RawCard["pricing"]) {
  const market = pricing?.cardmarket;
  const value = market?.trend ?? market?.avg;
  return typeof value === "number" ? value : null;
}

function englishForm(card: Pick<RawCard, "name" | "suffix">) {
  if (card.suffix) return card.suffix.toLowerCase();
  const lower = card.name.toLowerCase();
  return FORM_TOKENS.find((token) => lower.endsWith(` ${token}`) || lower.endsWith(token)) ?? "";
}

function japaneseForm(name: string) {
  const lower = name.toLowerCase();
  return FORM_TOKENS.find((token) => lower.endsWith(token)) ?? "";
}

function setIdFromCardId(cardId: string) {
  return cardId.replace(/-[^-]+$/, "");
}

function printFromCard(card: RawCard): CardPrintPrice {
  const setId = card.set?.id ?? "";
  return {
    id: card.id,
    name: card.name,
    setName: card.set?.name ?? setId,
    setCode: card.set?.tcgOnline || tcgLiveCode(setId) || setId.toUpperCase(),
    number: String(card.localId ?? ""),
    rarity: card.rarity ?? null,
    imageSmall: imageUrl(card.image, "low"),
    usd: usdPrice(card.pricing),
    eur: eurPrice(card.pricing),
  };
}

async function englishPrints(name: string): Promise<CardPrintPrice[]> {
  const query = encodeURIComponent(name.replace(/^basic\s+/i, "").trim());
  const briefs = await fetchTcgdex<RawBrief[]>(`cards?name=${query}`);
  const exact = briefs
    .filter((brief) => brief.name.toLowerCase() === name.toLowerCase())
    .slice(0, MAX_PRINTS);

  const prints = await Promise.all(
    exact.map(async (brief) => {
      try {
        const card = await fetchTcgdex<RawCard>(`cards/${encodeURIComponent(brief.id)}`);
        const setId = card.set?.id ?? "";
        return {
          id: card.id,
          name: card.name,
          setName: card.set?.name ?? setId,
          setCode: card.set?.tcgOnline || tcgLiveCode(setId) || setId.toUpperCase(),
          number: String(card.localId ?? brief.localId ?? ""),
          rarity: card.rarity ?? null,
          imageSmall: imageUrl(card.image ?? brief.image, "low"),
          usd: usdPrice(card.pricing),
          eur: eurPrice(card.pricing),
        } satisfies CardPrintPrice;
      } catch {
        return null;
      }
    }),
  );
  return prints.filter((print): print is CardPrintPrice => print != null);
}

async function resolveJapaneseName(card: RawCard): Promise<string | null> {
  try {
    const japanese = await fetchTcgdex<RawCard>(`cards/${encodeURIComponent(card.id)}`, "ja");
    if (japanese.name) return japanese.name;
  } catch {
    /* English ids often 404 in the Japanese catalog */
  }

  const dexId = card.dexId?.[0];
  if (!dexId) return null;
  try {
    const briefs = await fetchTcgdex<RawBrief[]>(`cards?dexId=${dexId}`, "ja");
    const wanted = englishForm(card);
    return briefs.find((brief) => japaneseForm(brief.name) === wanted)?.name ?? null;
  } catch {
    return null;
  }
}

async function japaneseSetMeta(setId: string) {
  try {
    const set = await fetchTcgdex<RawSet>(`sets/${encodeURIComponent(setId)}`, "ja");
    return {
      setName: set.name || setId,
      setCode: set.tcgOnline || set.abbreviation?.official || setId,
    };
  } catch {
    return { setName: setId, setCode: setId };
  }
}

async function japanesePrints(card: RawCard): Promise<JapanesePrint[]> {
  const name = await resolveJapaneseName(card);
  if (!name) return [];
  try {
    const briefs = await fetchTcgdex<RawBrief[]>(
      `cards?name=${encodeURIComponent(name)}`,
      "ja",
    );
    const exact = briefs
      .filter((brief) => brief.name === name)
      .slice(0, MAX_JP_PRINTS);
    const setIds = [...new Set(exact.map((brief) => setIdFromCardId(brief.id)))];
    const sets = new Map(
      await Promise.all(
        setIds.map(async (setId) => [setId, await japaneseSetMeta(setId)] as const),
      ),
    );
    const prints = await Promise.all(
      exact.map(async (brief) => {
        const setId = setIdFromCardId(brief.id);
        const meta = sets.get(setId);
        let rarity: string | null = null;
        let usd: number | null = null;
        let eur: number | null = null;
        let imageSmall = imageUrl(brief.image, "low");
        try {
          const full = await fetchTcgdex<RawCard>(
            `cards/${encodeURIComponent(brief.id)}`,
            "ja",
          );
          rarity = full.rarity && full.rarity !== "None" ? full.rarity : null;
          usd = usdPrice(full.pricing);
          eur = eurPrice(full.pricing);
          imageSmall = imageUrl(full.image ?? brief.image, "low");
        } catch {
          /* brief row is enough if the full Japanese card is missing */
        }
        return {
          id: brief.id,
          name: brief.name,
          setName: meta?.setName ?? setId,
          setCode: meta?.setCode ?? setId,
          number: String(brief.localId ?? brief.id.split("-").pop() ?? ""),
          rarity,
          imageSmall,
          usd,
          eur,
        } satisfies JapanesePrint;
      }),
    );
    return prints;
  } catch {
    return [];
  }
}

export async function getCardDetails(cardId: string): Promise<CardDetails> {
  if (!/^[a-z0-9.]+-[a-z0-9]+$/i.test(cardId)) {
    throw new Error("Invalid card id");
  }
  const card = await fetchTcgdex<RawCard>(`cards/${encodeURIComponent(cardId)}`);
  const setId = card.set?.id ?? "";
  const [foundPrints, jpPrints] = await Promise.all([
    englishPrints(card.name),
    japanesePrints(card),
  ]);
  const prints = (
    foundPrints.some((print) => print.id === card.id)
      ? foundPrints
      : [printFromCard(card), ...foundPrints]
  ).sort((a, b) => {
    if (a.id === card.id) return -1;
    if (b.id === card.id) return 1;
    return a.setName.localeCompare(b.setName) || a.number.localeCompare(b.number);
  });

  return {
    id: card.id,
    name: card.name,
    category: card.category ?? "Pokemon",
    stage: card.stage ?? null,
    suffix: card.suffix ?? null,
    evolveFrom: card.evolveFrom ?? null,
    hp: card.hp != null ? String(card.hp) : null,
    types: card.types ?? [],
    trainerType: card.trainerType ?? null,
    energyType: card.energyType ?? null,
    effect: card.effect ?? null,
    description: card.description ?? null,
    abilities: (card.abilities ?? []).flatMap((ability) =>
      ability.name && ability.effect
        ? [{ type: ability.type ?? "Ability", name: ability.name, effect: ability.effect }]
        : [],
    ),
    attacks: (card.attacks ?? []).flatMap((attack) =>
      attack.name
        ? [
            {
              name: attack.name,
              cost: attack.cost ?? [],
              damage:
                attack.damage != null
                  ? String(attack.damage)
                  : (attack.effect?.match(/\bdoes (\d+\+?) damage\b/i)?.[1] ?? null),
              effect: attack.effect ?? null,
            },
          ]
        : [],
    ),
    weaknesses: (card.weaknesses ?? []).flatMap((row) =>
      row.type ? [{ type: row.type, value: row.value ?? "" }] : [],
    ),
    resistances: (card.resistances ?? []).flatMap((row) =>
      row.type ? [{ type: row.type, value: row.value ?? "" }] : [],
    ),
    retreat: typeof card.retreat === "number" ? card.retreat : null,
    illustrator: card.illustrator ?? null,
    rarity: card.rarity ?? null,
    regulationMark: card.regulationMark ?? null,
    legal: {
      standard: Boolean(card.legal?.standard),
      expanded: Boolean(card.legal?.expanded),
    },
    setName: card.set?.name ?? setId,
    setCode: card.set?.tcgOnline || tcgLiveCode(setId) || setId.toUpperCase(),
    number: String(card.localId ?? ""),
    imageLarge: imageUrl(card.image, "high"),
    prints,
    japanesePrints: jpPrints,
  };
}
