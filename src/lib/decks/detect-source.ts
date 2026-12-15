import type { LimitlessCardEntry, LimitlessDecklist } from "@/lib/limitless/client";

/** Dependency-free so the client can validate pastes before calling the server. */
export type ImportSource =
  | { kind: "limitless-list"; id: string; url: string }
  | { kind: "play-limitless"; tournamentId: string; player: string; url: string }
  | { kind: "text"; text: string; lines: number }
  | { kind: "unsupported-url"; url: string }
  | { kind: "unknown" };

export const SUPPORTED_SOURCES = [
  "Limitless decklists",
  "Limitless online events",
  "TCG Live exports",
];

const LIMITLESS_LIST = /^(?:https?:\/\/)?(?:www\.)?limitlesstcg\.com\/decks\/list\/(\d+)\/?(?:[?#].*)?$/i;
const PLAY_LIMITLESS =
  /^(?:https?:\/\/)?play\.limitlesstcg\.com\/tournament\/([a-z0-9]+)\/player\/([^/?#\s]+)(?:\/decklist)?\/?(?:[?#].*)?$/i;
const LOOKS_LIKE_URL = /^(?:https?:\/\/|www\.)\S+$/i;

const ENERGY_SYMBOLS: Record<string, string> = {
  G: "Grass",
  R: "Fire",
  W: "Water",
  L: "Lightning",
  P: "Psychic",
  F: "Fighting",
  D: "Darkness",
  M: "Metal",
};

type Section = keyof LimitlessDecklist;

const HEADER = /^(pok[eé]mon|trainers?|energy|energies)\b[^a-z0-9]*\d*\)?\s*$/i;
// "4 Cynthia's Gible DRI 102", "4x Iono PAL 185", "1 Pecharunt PR-SV 149", "3 Rare Candy"
const CARD_LINE =
  /^(?:\*\s*)?(\d{1,2})\s*x?\s+(.+?)(?:\s+([A-Z][A-Z0-9]{1,4}(?:-[A-Z]{2,3})?)\s+([A-Z]{0,4}\d{1,3}[a-z]?))?\s*$/;

function sectionFromHeader(text: string): Section {
  const word = text.toLowerCase();
  if (word.startsWith("pok")) return "pokemon";
  if (word.startsWith("energ")) return "energy";
  return "trainer";
}

function cleanName(raw: string) {
  return raw
    .replace(/\{([GRWLPFDM])\}/g, (_, s: string) => ENERGY_SYMBOLS[s] ?? s)
    .replace(/\s+Energy\s+Energy$/i, " Energy")
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Parse a TCG Live / PTCGO style text export. Lines that aren't cards are skipped. */
export function parseDecklistText(text: string): LimitlessDecklist {
  const decklist: LimitlessDecklist = { pokemon: [], trainer: [], energy: [] };
  let section: Section = "pokemon";
  let sawHeader = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^total\s+cards/i.test(line)) continue;

    const header = line.match(HEADER);
    if (header) {
      section = sectionFromHeader(header[1]);
      sawHeader = true;
      continue;
    }

    const m = line.match(CARD_LINE);
    if (!m) continue;
    const name = cleanName(m[2]);
    if (!name || /^\d+$/.test(name)) continue;
    const entry: LimitlessCardEntry = {
      count: Number(m[1]),
      name,
      set: m[3] ?? "",
      number: m[4] ?? "",
    };
    const target: Section = sawHeader
      ? section
      : /\benergy$/i.test(name)
        ? "energy"
        : "pokemon";
    decklist[target].push(entry);
  }
  return decklist;
}

export function decklistLineCount(decklist: LimitlessDecklist) {
  return decklist.pokemon.length + decklist.trainer.length + decklist.energy.length;
}

export function detectSource(input: string): ImportSource {
  const text = input.trim();
  if (!text) return { kind: "unknown" };

  const single = !/\s/.test(text);
  if (single) {
    const list = text.match(LIMITLESS_LIST);
    if (list) return { kind: "limitless-list", id: list[1], url: `https://limitlesstcg.com/decks/list/${list[1]}` };
    const play = text.match(PLAY_LIMITLESS);
    if (play) {
      const player = decodeURIComponent(play[2]);
      return {
        kind: "play-limitless",
        tournamentId: play[1],
        player,
        url: `https://play.limitlesstcg.com/tournament/${play[1]}/player/${encodeURIComponent(player)}/decklist`,
      };
    }
    if (LOOKS_LIKE_URL.test(text) || /^[a-z0-9-]+\.[a-z]{2,}\/\S*$/i.test(text)) {
      return { kind: "unsupported-url", url: text };
    }
  }

  const lines = decklistLineCount(parseDecklistText(text));
  return lines > 0 ? { kind: "text", text, lines } : { kind: "unknown" };
}
