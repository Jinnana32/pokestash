export type UpstreamSet = {
  id: string;
  name: string;
  series?: string;
  releaseDate?: string;
  legalities?: Record<string, string>;
  images?: { symbol?: string; logo?: string };
  printedTotal?: number;
  total?: number;
  ptcgoCode?: string;
};

export type UpstreamCard = {
  id: string;
  name: string;
  number: string;
  rarity?: string;
  supertype: string;
  subtypes?: string[];
  types?: string[];
  regulationMark?: string;
  legalities?: Record<string, string>;
  artist?: string;
  hp?: string;
  evolvesFrom?: string;
  images?: { small?: string; large?: string };
  set: { id: string };
};

type Paged<T> = {
  data: T[];
  page: number;
  pageSize: number;
  count: number;
  totalCount: number;
};

function getBaseUrl() {
  return (
    process.env.RARITYDB_BASE_URL?.replace(/\/$/, "") ||
    "https://api.pokemontcg.io/v2"
  );
}

function getHeaders() {
  const key = process.env.RARITYDB_API_KEY;
  const headers: HeadersInit = { Accept: "application/json" };
  if (key) {
    headers["X-Api-Key"] = key;
  }
  return headers;
}

async function fetchPage<T>(
  path: string,
  page: number,
  pageSize = 250,
): Promise<Paged<T>> {
  const url = new URL(`${getBaseUrl()}${path}`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("pageSize", String(pageSize));

  const res = await fetch(url, {
    headers: getHeaders(),
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Catalog fetch failed (${res.status}): ${body}`);
  }

  return res.json() as Promise<Paged<T>>;
}

export async function fetchAllSets(): Promise<UpstreamSet[]> {
  const all: UpstreamSet[] = [];
  let page = 1;
  for (;;) {
    const result = await fetchPage<UpstreamSet>("/sets", page);
    all.push(...result.data);
    if (all.length >= result.totalCount || result.data.length === 0) break;
    page += 1;
  }
  return all;
}

export async function fetchAllCards(
  onPage?: (page: number, totalPages: number) => void,
): Promise<UpstreamCard[]> {
  const all: UpstreamCard[] = [];
  let page = 1;
  let totalPages = 1;

  for (;;) {
    const result = await fetchPage<UpstreamCard>("/cards", page);
    totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));
    onPage?.(page, totalPages);
    all.push(...result.data);
    if (all.length >= result.totalCount || result.data.length === 0) break;
    page += 1;
  }

  return all;
}

export function mapSetToRow(set: UpstreamSet) {
  return {
    id: set.id,
    name: set.name,
    series: set.series ?? null,
    release_date: set.releaseDate
      ? set.releaseDate.replace(/\//g, "-")
      : null,
    legalities: set.legalities ?? null,
    symbol_url: set.images?.symbol ?? null,
    logo_url: set.images?.logo ?? null,
    printed_total: set.printedTotal ?? null,
    total: set.total ?? null,
    ptcgo_code: set.ptcgoCode ?? null,
    updated_at: new Date().toISOString(),
  };
}

export function mapCardToRow(card: UpstreamCard) {
  return {
    id: card.id,
    set_id: card.set.id,
    name: card.name,
    number: card.number,
    rarity: card.rarity ?? null,
    supertype: card.supertype,
    subtypes: card.subtypes ?? null,
    types: card.types ?? null,
    regulation_mark: card.regulationMark ?? null,
    legalities: card.legalities ?? null,
    artist: card.artist ?? null,
    image_small: card.images?.small ?? null,
    image_large: card.images?.large ?? null,
    hp: card.hp ?? null,
    evolves_from: card.evolvesFrom ?? null,
    updated_at: new Date().toISOString(),
  };
}
