import { getCardById, searchCards } from "@/lib/cards/tcgdex";
import { tcgLiveCode } from "@/lib/limitless/set-codes";

const MAX_PRINTINGS = 24;
const CONCURRENCY = 6;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export type CardPrinting = {
  id: string;
  name: string;
  setId: string;
  setName: string;
  setCode: string;
  number: string;
  releaseDate: string | null;
  imageSmall: string | null;
  supertype: string;
  standardLegal: boolean;
  expandedLegal: boolean;
};

const cache = new Map<string, { at: number; value: CardPrinting[] }>();

/** Compare card names loosely: case, curly quotes and a leading "Basic" are ignored. */
export function normalizeCardName(name: string) {
  return name
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/^basic\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every printing of an exact card name, newest set first. */
export async function findPrintings(name: string): Promise<CardPrinting[]> {
  const key = normalizeCardName(name);
  if (key.length < 2) return [];
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const query = name.replace(/^basic\s+/i, "").replace(/[’`]/g, "'").trim();
  const briefs = await searchCards(query, { limit: 100 });
  const exact = briefs.filter((c) => normalizeCardName(c.name) === key).slice(0, MAX_PRINTINGS);

  const printings: CardPrinting[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, exact.length) }, async () => {
      while (next < exact.length) {
        const brief = exact[next++];
        try {
          const card = await getCardById(brief.id);
          if (!card) continue;
          const legal = (card.legalities ?? {}) as Record<string, string>;
          printings.push({
            id: card.id,
            name: card.name,
            setId: card.set_id,
            setName: card._setUpsert.name,
            setCode: tcgLiveCode(card.set_id) ?? card.set_id.toUpperCase(),
            number: card.number,
            releaseDate: card._setUpsert.release_date,
            imageSmall: card.image_small,
            supertype: card.supertype,
            standardLegal: legal.standard === "Legal",
            expandedLegal: legal.expanded === "Legal",
          });
        } catch {
          /* skip unreachable printing */
        }
      }
    }),
  );

  printings.sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));
  cache.set(key, { at: Date.now(), value: printings });
  return printings;
}

/** The printing to use when a list gives only a name: newest Standard-legal, else newest. */
export async function preferredPrinting(name: string) {
  const printings = await findPrintings(name);
  return printings.find((p) => p.standardLegal) ?? printings[0] ?? null;
}
