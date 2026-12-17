import type { DeckFormat } from "@/lib/types/database";

/**
 * Official-event data scraped from limitlesstcg.com (it has no public API).
 * All parsing of Limitless markup lives in this file.
 */
const BASE_URL = "https://limitlesstcg.com";
const LISTING_REVALIDATE = 6 * 3600;
const DECKLIST_REVALIDATE = 7 * 24 * 3600;

export type LimitlessCardEntry = {
  count: number;
  set: string;
  number: string;
  name: string;
  /** Limitless XS thumbnail, when the source list includes one. */
  image?: string | null;
};

export type LimitlessDecklist = {
  pokemon: LimitlessCardEntry[];
  trainer: LimitlessCardEntry[];
  energy: LimitlessCardEntry[];
};

export type LimitlessArchetype = {
  id: string;
  name: string;
  icons: string[];
};

export type LimitlessTournament = {
  id: string;
  name: string;
  /** ISO date (yyyy-mm-dd). */
  date: string;
  players: number;
  country: string | null;
  winner: string | null;
};

export type LimitlessStanding = {
  placing: number | null;
  player: string;
  country: string | null;
  deck: LimitlessArchetype | null;
  listId: string;
};

export type ArchetypeSummary = LimitlessArchetype & {
  rank: number;
  points: number;
  share: number;
};

export type ArchetypeResult = {
  placing: number | null;
  player: string;
  listId: string;
  tournament: Pick<LimitlessTournament, "id" | "name" | "date">;
};

export type LimitlessPlayerSummary = {
  id: string;
  name: string;
  country: string | null;
  rank: number | null;
  points: number | null;
};

export type LimitlessPlayerResult = {
  placing: number | null;
  listId: string;
  deck: LimitlessArchetype | null;
  tournament: Pick<LimitlessTournament, "id" | "name" | "date">;
};

export type LimitlessPlayerResults = {
  player: { id: string; name: string };
  results: LimitlessPlayerResult[];
};

export type OfficialDecklist = {
  listId: string;
  title: string;
  decklist: LimitlessDecklist;
};

export class LimitlessParseError extends Error {}

async function fetchPage(path: string, revalidate: number) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      Accept: "text/html",
      "User-Agent": "PokeSashTCG/1.0 (deck builder; links back to limitlesstcg.com)",
    },
    next: { revalidate },
  });
  if (!res.ok) throw new Error(`Limitless request failed (${res.status})`);
  return res.text();
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  eacute: "é",
};

function decode(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}

function stripTags(html: string) {
  return decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function attr(html: string, name: string) {
  const m = html.match(new RegExp(`${name}="([^"]*)"`));
  return m ? decode(m[1]) : null;
}

function rows(html: string) {
  return html.match(/<tr[\s\S]*?<\/tr>/g) ?? [];
}

function cells(row: string) {
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
}

function pokemonIcons(html: string) {
  return [...html.matchAll(/class="pokemon"[^>]*alt="([^"]+)"/g)].map((m) => m[1]);
}

function parsePlacing(text: string) {
  const n = parseInt(text, 10);
  return Number.isFinite(n) ? n : null;
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const MONTH_ABBR = MONTHS.map((month) => month.slice(0, 3));

function isoFromParts(day: string, month: number, year: string) {
  const fullYear = year.length === 2 ? `20${year}` : year;
  return `${fullYear}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** "3rd December 2026" -> "2026-12-03", without timezone shifts. */
function toIsoDate(text: string) {
  const m = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})/i);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!m || !month) return text;
  return isoFromParts(m[1], month, m[3]);
}

/** "28 Nov 26" -> "2026-11-28". */
function toIsoDateFromShort(text: string) {
  const m = text.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2}|\d{4})$/);
  const month = m ? MONTH_ABBR.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!m || !month) return toIsoDate(text);
  return isoFromParts(m[1], month, m[3]);
}

function parsePlayerName(html: string, fallback: string) {
  const title = stripTags(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
  const name = title
    .replace(/\s+–\s+Limitless$/, "")
    .replace(/\s+-\s+(Player Profile|Tournament History)$/, "")
    .trim();
  return name || fallback;
}

function parsePlayerDeck(row: string): LimitlessArchetype | null {
  const deckId = row.match(/href="\/decks\/(\d+)/)?.[1];
  if (!deckId) return null;
  return {
    id: deckId,
    name: attr(row, "data-tooltip") ?? "Unknown deck",
    icons: pokemonIcons(row),
  };
}

function expectRows<T>(items: T[], what: string) {
  if (items.length === 0) {
    throw new LimitlessParseError(`Couldn't read ${what} from Limitless`);
  }
  return items;
}

export async function getRecentTournaments(format: DeckFormat): Promise<LimitlessTournament[]> {
  const html = await fetchPage(`/tournaments?format=${format}`, LISTING_REVALIDATE);
  const tournaments = rows(html).flatMap((row) => {
    const id = row.match(/href="\/tournaments\/(\d+)"/)?.[1];
    // Japanese events (standard-jp) use a different card pool.
    if (!id || attr(row, "data-format") !== format) return [];
    return [
      {
        id,
        name: attr(row, "data-name") ?? "Tournament",
        date: attr(row, "data-date") ?? "",
        players: Number(attr(row, "data-players")) || 0,
        country: attr(row, "data-country"),
        winner: attr(row, "data-winner")?.replace(/^[A-Z]{2}-/, "") ?? null,
      },
    ];
  });
  return expectRows(tournaments, "tournaments");
}

/** Standings that published a decklist, best finishes first. */
export async function getStandings(tournamentId: string): Promise<LimitlessStanding[]> {
  if (!/^\d+$/.test(tournamentId)) return [];
  const html = await fetchPage(`/tournaments/${tournamentId}`, LISTING_REVALIDATE);
  const standings = rows(html).flatMap((row) => {
    const listId = row.match(/href="\/decks\/list\/(\d+)"/)?.[1];
    if (!listId) return [];
    const deckId = row.match(/href="\/decks\/(\d+)"/)?.[1];
    const deckName = attr(row, "data-deck");
    return [
      {
        placing: parsePlacing(attr(row, "data-rank") ?? ""),
        player: attr(row, "data-name") ?? "Unknown player",
        country: attr(row, "data-country"),
        deck: deckId
          ? { id: deckId, name: deckName ?? "Unknown deck", icons: pokemonIcons(row) }
          : null,
        listId,
      },
    ];
  });
  return standings.sort(
    (a, b) => (a.placing ?? Number.MAX_SAFE_INTEGER) - (b.placing ?? Number.MAX_SAFE_INTEGER),
  );
}

function parseArchetypes(html: string): ArchetypeSummary[] {
  return rows(html).flatMap((row) => {
    const link = row.match(/<a href="\/decks\/(\d+)">([\s\S]*?)<\/a>/);
    if (!link) return [];
    const td = cells(row);
    return [
      {
        id: link[1],
        name: stripTags(link[2]),
        icons: pokemonIcons(row),
        rank: parseInt(stripTags(td[0] ?? ""), 10) || 0,
        points: parseInt(stripTags(td[3] ?? "").replace(/\D/g, ""), 10) || 0,
        share: (parseFloat(stripTags(td[4] ?? "")) || 0) / 100,
      },
    ];
  });
}

function decksRankingPath(format: DeckFormat, time?: string) {
  const params = new URLSearchParams({ format });
  if (time) params.set("time", time);
  return `/decks?${params}`;
}

/**
 * Official deck rankings for the current trend.
 * Limitless `format=standard` without a time window ranks all-time Standard,
 * which still surfaces rotated decks such as Lugia and Charizard ex.
 */
export async function getArchetypes(format: DeckFormat): Promise<ArchetypeSummary[]> {
  const windows =
    format === "standard" ? ["1months", "3months"] : ["1months", "3months", "12months", undefined];
  for (const time of windows) {
    const html = await fetchPage(decksRankingPath(format, time), LISTING_REVALIDATE);
    const archetypes = parseArchetypes(html);
    if (archetypes.length) return archetypes;
  }
  throw new LimitlessParseError("Couldn't read deck rankings from Limitless");
}

function parseArchetypeResults(html: string, format: DeckFormat): ArchetypeResult[] {
  const results: ArchetypeResult[] = [];
  let tournament: ArchetypeResult["tournament"] | null = null;
  let masters = true;

  for (const row of rows(html)) {
    const heading = row.match(
      /sub-heading[\s\S]*?href="\/tournaments\/(\d+)(?:\/(SR|JR))?">([\s\S]*?)<\/a>/,
    );
    if (heading) {
      masters = !heading[2];
      if (!masters) {
        tournament = null;
        continue;
      }
      const [datePart, ...nameParts] = stripTags(heading[3]).split(" - ");
      tournament = {
        id: heading[1],
        name: nameParts.join(" - ") || datePart,
        date: toIsoDate(datePart),
      };
      continue;
    }
    const listId = row.match(/href="\/decks\/list\/(\d+)"/)?.[1];
    if (!listId || !tournament || !masters) continue;
    if (row.match(/class="format"[^>]*alt="([^"]+)"/)?.[1] !== format) continue;
    const td = cells(row);
    results.push({
      placing: parsePlacing(stripTags(td[1] ?? "")),
      player: stripTags(td[3] ?? "") || "Unknown player",
      listId,
      tournament,
    });
  }
  return results;
}

function archetypeResultsPath(archetypeId: string, format: DeckFormat, time?: string) {
  const params = new URLSearchParams({ format, division: "ma" });
  if (time) params.set("time", time);
  return `/decks/${archetypeId}/results?${params}`;
}

/** Official Masters placings for one archetype from the Limitless results page. */
export async function getArchetypeResults(
  format: DeckFormat,
  archetypeId: string,
): Promise<ArchetypeResult[]> {
  if (!/^\d+$/.test(archetypeId)) return [];
  const windows = format === "standard" ? ["1months", "3months"] : [undefined];
  for (const time of windows) {
    const html = await fetchPage(archetypeResultsPath(archetypeId, format, time), LISTING_REVALIDATE);
    const results = parseArchetypeResults(html, format);
    if (results.length) return results;
  }
  return [];
}

function parsePlayerSummaries(html: string, ranked: boolean): LimitlessPlayerSummary[] {
  return rows(html).flatMap((row) => {
    const link = row.match(/href="\/players\/(\d+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) return [];
    const td = cells(row);
    const country = row.match(/class="flag"[^>]*alt="([^"]+)"/)?.[1] ?? null;
    return [
      {
        id: link[1],
        name: stripTags(link[2]) || "Unknown player",
        country,
        rank: ranked ? parseInt(stripTags(td[0] ?? ""), 10) || null : null,
        points: ranked ? parseInt(stripTags(td[4] ?? "").replace(/\D/g, ""), 10) || null : null,
      },
    ];
  });
}

/** Official Championship Point rankings, or a name search across Limitless players. */
export async function getPlayers(
  format: DeckFormat,
  query = "",
): Promise<LimitlessPlayerSummary[]> {
  const q = query.trim();
  if (q) {
    const html = await fetchPage(`/players?q=${encodeURIComponent(q)}`, LISTING_REVALIDATE);
    return parsePlayerSummaries(html, false);
  }
  const html = await fetchPage(`/players?format=${format}`, LISTING_REVALIDATE);
  const players = parsePlayerSummaries(html, true);
  // Expanded rankings are often empty because official Expanded events are rare.
  if (format === "expanded") return players;
  return expectRows(players, "player rankings");
}

/** Published official lists for one player, newest first. */
export async function getPlayerResults(
  format: DeckFormat,
  playerId: string,
): Promise<LimitlessPlayerResults> {
  if (!/^\d+$/.test(playerId)) {
    return { player: { id: playerId, name: "Unknown player" }, results: [] };
  }
  const html = await fetchPage(
    `/players/${playerId}/results?format=${format}`,
    LISTING_REVALIDATE,
  );
  const results = rows(html)
    .flatMap((row) => {
      const listId = row.match(/href="\/decks\/list\/(\d+)"/)?.[1];
      const tournamentId = row.match(/href="\/tournaments\/(\d+)"/)?.[1];
      if (!listId || !tournamentId) return [];
      const td = cells(row);
      const tournamentName =
        stripTags(row.match(/href="\/tournaments\/\d+">([\s\S]*?)<\/a>/)?.[1] ?? "") ||
        "Tournament";
      return [
        {
          placing: parsePlacing(stripTags(td[2] ?? "")),
          listId,
          deck: parsePlayerDeck(row),
          tournament: {
            id: tournamentId,
            name: tournamentName,
            date: toIsoDateFromShort(stripTags(td[0] ?? "")),
          },
        },
      ];
    })
    .sort((a, b) => b.tournament.date.localeCompare(a.tournament.date));
  return {
    player: { id: playerId, name: parsePlayerName(html, "Unknown player") },
    results,
  };
}

export async function getDecklist(listId: string): Promise<OfficialDecklist> {
  if (!/^\d+$/.test(listId)) throw new LimitlessParseError("Invalid list id");
  const html = await fetchPage(`/decks/list/${listId}`, DECKLIST_REVALIDATE);
  const decklist: LimitlessDecklist = { pokemon: [], trainer: [], energy: [] };

  const blocks = html.split('class="decklist-card"').slice(1);
  for (const block of blocks) {
    const type = attr(block, "data-type");
    const set = attr(block, "data-set");
    const number = attr(block, "data-number");
    const name = attr(block, "data-name");
    const image = attr(block, "data-image");
    const count = parseInt(block.match(/class="card-count">\s*(\d+)/)?.[1] ?? "", 10);
    if (!set || !number || !name || !count) continue;
    const section = type === "pokemon" || type === "trainer" || type === "energy" ? type : "trainer";
    decklist[section].push({ count, set, number, name, image });
  }
  expectRows(blocks, "the decklist");

  const title = stripTags(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\s+–\s+Limitless$/, "");
  return { listId, title, decklist };
}

const PLAY_API = "https://play.limitlesstcg.com/api";

type PlayStanding = {
  player: string;
  name: string;
  deck?: { name?: string } | null;
  decklist?: Partial<LimitlessDecklist> | null;
};

/** A player's list from an online event on play.limitlesstcg.com (public JSON API). */
export async function getPlayDecklist(tournamentId: string, player: string) {
  if (!/^[a-z0-9]+$/i.test(tournamentId)) throw new LimitlessParseError("Invalid tournament id");
  const res = await fetch(`${PLAY_API}/tournaments/${tournamentId}/standings`, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`Limitless request failed (${res.status})`);
  const standings = (await res.json()) as PlayStanding[];
  const wanted = player.toLowerCase();
  const row = standings.find((s) => s.player?.toLowerCase() === wanted);
  if (!row) throw new LimitlessParseError("That player isn't in this tournament's standings");
  const decklist: LimitlessDecklist = {
    pokemon: row.decklist?.pokemon ?? [],
    trainer: row.decklist?.trainer ?? [],
    energy: row.decklist?.energy ?? [],
  };
  if (decklistTotal(decklist) === 0) {
    throw new LimitlessParseError("This player's decklist isn't published");
  }
  return {
    title: `${row.deck?.name ?? "Deck"} by ${row.name || row.player}`,
    decklist,
  };
}

export function decklistTotal(decklist: LimitlessDecklist) {
  return [...decklist.pokemon, ...decklist.trainer, ...decklist.energy].reduce(
    (sum, c) => sum + c.count,
    0,
  );
}

export function limitlessUrl(path: string) {
  return `${BASE_URL}${path}`;
}
