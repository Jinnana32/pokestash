import { NextResponse } from "next/server";

import { ensureCardInDb } from "@/lib/cards/ensure";
import { tables } from "@/lib/db/tables";
import type { LimitlessCardEntry, LimitlessDecklist } from "@/lib/limitless/client";
import { resolveDecklist } from "@/lib/limitless/resolve";
import { createClient } from "@/lib/supabase/server";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";

const MAX_ENTRIES = 80;
const LOCATIONS: CollectionLocation[] = ["binder", "stash", "bulk"];

export const maxDuration = 60;

function parseEntries(raw: unknown): LimitlessCardEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { count, set, number, name } = item as Record<string, unknown>;
    const qty = Number(count);
    if (!Number.isInteger(qty) || qty < 1 || qty > 60) return [];
    if (typeof set !== "string" || typeof name !== "string") return [];
    return [{ count: qty, set, number: String(number ?? ""), name }];
  });
}

function parseDecklist(raw: unknown): LimitlessDecklist | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const decklist = {
    pokemon: parseEntries(obj.pokemon),
    trainer: parseEntries(obj.trainer),
    energy: parseEntries(obj.energy),
  };
  const size = decklist.pokemon.length + decklist.trainer.length + decklist.energy.length;
  return size > 0 && size <= MAX_ENTRIES ? decklist : null;
}

/** `cards: [{ cardId, quantity }]`, as chosen in the import review step. */
function parseCards(raw: unknown): Map<string, number> | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ENTRIES) return null;
  const quantities = new Map<string, number>();
  for (const item of raw) {
    const { cardId, quantity } = (item ?? {}) as Record<string, unknown>;
    const qty = Number(quantity);
    if (typeof cardId !== "string" || !/^[\w.-]+$/.test(cardId)) return null;
    if (!Number.isInteger(qty) || qty < 1 || qty > 60) return null;
    quantities.set(cardId, (quantities.get(cardId) ?? 0) + qty);
  }
  return quantities;
}

function parseLocation(raw: unknown): CollectionLocation | null {
  const location = (raw as { location?: unknown } | null)?.location;
  return LOCATIONS.includes(location as CollectionLocation) ? (location as CollectionLocation) : null;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const name =
    typeof body?.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 120)
      : "Imported deck";
  const format: DeckFormat = body?.format === "expanded" ? "expanded" : "standard";
  const addLocation = body?.addToCollection ? parseLocation(body.addToCollection) : null;

  let quantities: Map<string, number>;
  const unresolved: LimitlessCardEntry[] = [];

  if (body?.cards !== undefined) {
    const parsed = parseCards(body.cards);
    if (!parsed) {
      return NextResponse.json({ error: "A valid card list is required" }, { status: 400 });
    }
    const results = await Promise.allSettled([...parsed.keys()].map((id) => ensureCardInDb(id)));
    const failed = [...parsed.keys()].filter((_, i) => results[i].status === "rejected");
    if (failed.length) {
      return NextResponse.json(
        { error: `Couldn't find ${failed.length} of the chosen cards: ${failed.join(", ")}` },
        { status: 422 },
      );
    }
    quantities = parsed;
  } else {
    const decklist = parseDecklist(body?.decklist);
    if (!decklist) {
      return NextResponse.json({ error: "A valid decklist is required" }, { status: 400 });
    }
    let resolved;
    try {
      resolved = await resolveDecklist(decklist);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Couldn't resolve cards" },
        { status: 500 },
      );
    }
    quantities = new Map();
    for (const entry of resolved) {
      if (!entry.cardId) {
        unresolved.push({ count: entry.count, set: entry.set, number: entry.number, name: entry.name });
        continue;
      }
      quantities.set(entry.cardId, (quantities.get(entry.cardId) ?? 0) + entry.count);
    }
    if (quantities.size === 0) {
      return NextResponse.json(
        { error: "None of the cards in this list could be matched", unresolved },
        { status: 422 },
      );
    }
  }

  const { data: deck, error: deckError } = await supabase
    .from(tables.decks)
    .insert({ user_id: user.id, name, format })
    .select("id")
    .single();
  if (deckError || !deck) {
    return NextResponse.json({ error: deckError?.message ?? "Couldn't create deck" }, { status: 500 });
  }

  const { error: cardsError } = await supabase.from(tables.deckCards).insert(
    [...quantities].map(([card_id, quantity]) => ({ deck_id: deck.id, card_id, quantity })),
  );
  if (cardsError) {
    await supabase.from(tables.decks).delete().eq("id", deck.id);
    return NextResponse.json({ error: cardsError.message }, { status: 500 });
  }

  let addedToCollection = 0;
  let collectionError: string | null = null;
  if (addLocation) {
    try {
      addedToCollection = await addMissingCopies(supabase, user.id, quantities, addLocation);
    } catch (error) {
      collectionError = error instanceof Error ? error.message : "Couldn't update collection";
    }
  }

  return NextResponse.json({
    data: { deckId: deck.id as string, unresolved, addedToCollection, collectionError },
  });
}

/** Add only the copies the player is short of, so owned cards aren't double-counted. */
async function addMissingCopies(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  quantities: Map<string, number>,
  location: CollectionLocation,
) {
  const ids = [...quantities.keys()];
  const { data: owned, error } = await supabase
    .from(tables.collectionItems)
    .select("id, card_id, quantity, location")
    .eq("user_id", userId)
    .in("card_id", ids);
  if (error) throw error;

  const ownedTotal = new Map<string, number>();
  const atLocation = new Map<string, { id: string; quantity: number }>();
  for (const row of owned ?? []) {
    ownedTotal.set(row.card_id, (ownedTotal.get(row.card_id) ?? 0) + row.quantity);
    if (row.location === location) atLocation.set(row.card_id, { id: row.id, quantity: row.quantity });
  }

  let added = 0;
  const inserts: { user_id: string; card_id: string; quantity: number; location: CollectionLocation }[] = [];
  for (const [cardId, needed] of quantities) {
    const missing = needed - (ownedTotal.get(cardId) ?? 0);
    if (missing <= 0) continue;
    added += missing;
    const existing = atLocation.get(cardId);
    if (existing) {
      const { error: updateError } = await supabase
        .from(tables.collectionItems)
        .update({ quantity: existing.quantity + missing })
        .eq("id", existing.id);
      if (updateError) throw updateError;
    } else {
      inserts.push({ user_id: userId, card_id: cardId, quantity: missing, location });
    }
  }
  if (inserts.length) {
    const { error: insertError } = await supabase.from(tables.collectionItems).insert(inserts);
    if (insertError) throw insertError;
  }
  return added;
}
