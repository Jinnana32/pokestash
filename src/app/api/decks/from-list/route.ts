import { NextResponse } from "next/server";

import { tables } from "@/lib/db/tables";
import type { LimitlessCardEntry, LimitlessDecklist } from "@/lib/limitless/client";
import { resolveDecklist } from "@/lib/limitless/resolve";
import { createClient } from "@/lib/supabase/server";
import type { DeckFormat } from "@/lib/types/database";

const MAX_ENTRIES = 80;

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

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const decklist = parseDecklist(body?.decklist);
  if (!decklist) {
    return NextResponse.json({ error: "A valid decklist is required" }, { status: 400 });
  }
  const name =
    typeof body?.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 120)
      : "Imported deck";
  const format: DeckFormat = body?.format === "expanded" ? "expanded" : "standard";

  let resolved;
  try {
    resolved = await resolveDecklist(decklist);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn't resolve cards" },
      { status: 500 },
    );
  }

  const quantities = new Map<string, number>();
  const unresolved: LimitlessCardEntry[] = [];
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

  return NextResponse.json({ data: { deckId: deck.id as string, unresolved } });
}
