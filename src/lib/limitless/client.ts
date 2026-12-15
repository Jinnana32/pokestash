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
      "User-Agent": "Pokestash/1.0 (deck builder; links back to limitlesstcg.com)",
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

/** "3rd December 2026" -> "2026-12-03", without timezone shifts. */
function toIsoDate(text: string) {
  const m = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})/i);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!m || !month) return text;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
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

/** Official deck rankings (points and share across recent majors). */
export async function getArchetypes(format: DeckFormat): Promise<ArchetypeSummary[]> {
  const html = await fetchPage(`/decks?format=${format}`, LISTING_REVALIDATE);
  const archetypes = rows(html).flatMap((row) => {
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
  return expectRows(archetypes, "deck rankings");
}

/** Recent official placings for one archetype, grouped by event on the page. */
export async function getArchetypeResults(
  format: DeckFormat,
  archetypeId: string,
): Promise<ArchetypeResult[]> {
  if (!/^\d+$/.test(archetypeId)) return [];
  const html = await fetchPage(`/decks/${archetypeId}`, LISTING_REVALIDATE);
  const results: ArchetypeResult[] = [];
  let tournament: ArchetypeResult["tournament"] | null = null;

  for (const row of rows(html)) {
    const heading = row.match(/sub-heading[\s\S]*?href="\/tournaments\/(\d+)">([\s\S]*?)<\/a>/);
    if (heading) {
      const [datePart, ...nameParts] = stripTags(heading[2]).split(" - ");
      tournament = { id: heading[1], name: nameParts.join(" - ") || datePart, date: toIsoDate(datePart) };
      continue;
    }
    const listId = row.match(/href="\/decks\/list\/(\d+)"/)?.[1];
    if (!listId || !tournament) continue;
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
    const count = parseInt(block.match(/class="card-count">\s*(\d+)/)?.[1] ?? "", 10);
    if (!set || !number || !name || !count) continue;
    const section = type === "pokemon" || type === "trainer" || type === "energy" ? type : "trainer";
    decklist[section].push({ count, set, number, name });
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
