import { ensureCardInDb } from "@/lib/cards/ensure";
import { preferredPrinting } from "@/lib/cards/printings";
import { resolveCardForImport } from "@/lib/cards/tcgdex";
import { tables } from "@/lib/db/tables";
import type { LimitlessCardEntry, LimitlessDecklist } from "@/lib/limitless/client";
import { candidateCardIds, fallbackSetId } from "@/lib/limitless/set-codes";
import { createAdminClient } from "@/lib/supabase/admin";

const CONCURRENCY = 6;

export type ResolvedEntry = LimitlessCardEntry & {
  section: keyof LimitlessDecklist;
  cardId: string | null;
};

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Strip prefixes Limitless omits ("Basic Darkness Energy" vs "Darkness Energy"). */
function normalizeName(name: string) {
  return name
    .toLowerCase()
    .replace(/^basic\s+/, "")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Map every Limitless entry to a catalog card id, syncing missing cards
 * from TCGdex into the catalog. Unresolvable entries get `cardId: null`.
 */
export async function resolveDecklist(decklist: LimitlessDecklist): Promise<ResolvedEntry[]> {
  const entries = (["pokemon", "trainer", "energy"] as const).flatMap((section) =>
    decklist[section].map((entry) => ({ ...entry, section })),
  );
  const candidates = entries.map((e) => candidateCardIds(e.set, e.number));

  const admin = createAdminClient();
  const allIds = [...new Set(candidates.flat())];
  const known = new Set<string>();
  if (allIds.length) {
    const { data } = await admin.from(tables.cards).select("id").in("id", allIds);
    for (const row of data ?? []) known.add(row.id as string);
  }

  const indexed = entries.map((entry, i) => ({ entry, ids: candidates[i] }));
  return mapLimit(indexed, CONCURRENCY, async ({ entry, ids }) => {
    const cached = ids.find((id) => known.has(id));
    if (cached) return { ...entry, cardId: cached };

    if (!entry.set) return { ...entry, cardId: await resolveByName(entry.name) };

    for (const id of ids) {
      try {
        const card = await ensureCardInDb(id);
        return { ...entry, cardId: card.id };
      } catch {
        /* try next candidate */
      }
    }

    const setScope = fallbackSetId(entry.set, entry.number);
    for (const setId of setScope ? [setScope, undefined] : [undefined]) {
      try {
        const card = await resolveCardForImport({
          name: entry.name,
          number: setId === setScope ? undefined : entry.number,
          setId,
        });
        if (card && normalizeName(card.name) === normalizeName(entry.name)) {
          await ensureCardInDb(card.id);
          return { ...entry, cardId: card.id };
        }
      } catch {
        /* try next scope */
      }
    }
    return { ...entry, cardId: await resolveByName(entry.name) };
  });
}

/** Newest Standard-legal printing for a bare card name, synced into the catalog. */
async function resolveByName(name: string): Promise<string | null> {
  try {
    const printing = await preferredPrinting(name);
    if (!printing) return null;
    await ensureCardInDb(printing.id);
    return printing.id;
  } catch {
    return null;
  }
}
