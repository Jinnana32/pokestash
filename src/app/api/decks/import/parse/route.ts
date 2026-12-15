import { NextResponse } from "next/server";

import { tables } from "@/lib/db/tables";
import { detectSource } from "@/lib/decks/detect-source";
import { loadImport, UnsupportedImportError } from "@/lib/decks/import";
import {
  sectionForSupertype,
  type ImportCardPreview,
  type ImportEntry,
  type ParsedImport,
} from "@/lib/decks/import-types";
import { LimitlessParseError } from "@/lib/limitless/client";
import { resolveDecklist } from "@/lib/limitless/resolve";
import { tcgLiveCode } from "@/lib/limitless/set-codes";
import { createClient } from "@/lib/supabase/server";

const MAX_INPUT = 20_000;

export const maxDuration = 60;

type PreviewRow = {
  id: string;
  name: string;
  set_id: string;
  number: string;
  supertype: string;
  image_small: string | null;
  sets: { name: string | null; ptcgo_code: string | null } | null;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const input = typeof body?.input === "string" ? body.input.slice(0, MAX_INPUT) : "";
  const source = detectSource(input);

  let loaded;
  try {
    loaded = await loadImport(source);
  } catch (error) {
    const known = error instanceof UnsupportedImportError || error instanceof LimitlessParseError;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn't read that decklist" },
      { status: known ? 422 : 502 },
    );
  }

  const resolved = await resolveDecklist(loaded.decklist);
  if (resolved.length === 0) {
    return NextResponse.json({ error: "No cards found in that decklist." }, { status: 422 });
  }

  const ids = [...new Set(resolved.flatMap((r) => (r.cardId ? [r.cardId] : [])))];
  const previews = new Map<string, ImportCardPreview>();
  if (ids.length) {
    const { data } = await supabase
      .from(tables.cards)
      .select("id, name, set_id, number, supertype, image_small, sets:set_id(name, ptcgo_code)")
      .in("id", ids);
    for (const row of (data ?? []) as unknown as PreviewRow[]) {
      previews.set(row.id, {
        id: row.id,
        name: row.name,
        setId: row.set_id,
        setName: row.sets?.name ?? null,
        setCode: tcgLiveCode(row.set_id) ?? row.sets?.ptcgo_code ?? row.set_id.toUpperCase(),
        number: row.number,
        supertype: row.supertype,
        imageSmall: row.image_small,
      });
    }
  }

  const entries: ImportEntry[] = resolved.map((r, i) => {
    const card = r.cardId ? (previews.get(r.cardId) ?? null) : null;
    return {
      key: `${i}-${r.set}-${r.number}-${r.name}`,
      count: r.count,
      name: r.name,
      set: r.set,
      number: r.number,
      section: card ? sectionForSupertype(card.supertype, r.section) : r.section,
      card,
    };
  });

  const result: ParsedImport = { title: loaded.title, sourceUrl: loaded.sourceUrl, entries };
  return NextResponse.json({ data: result });
}
