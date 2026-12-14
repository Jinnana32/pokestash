import { NextResponse } from "next/server";

import { ensureCardInDb } from "@/lib/cards/ensure";
import { resolveCardForImport } from "@/lib/cards/tcgdex";
import { parseCollectionCsv, type ParsedImportRow } from "@/lib/csv/parse";
import { createClient } from "@/lib/supabase/server";
import { tables } from "@/lib/db/tables";

type ResolveResult = ParsedImportRow & {
  resolvedCardId?: string;
  resolvedName?: string;
};

async function resolveRows(rows: ParsedImportRow[]): Promise<ResolveResult[]> {
  const resolved: ResolveResult[] = [];

  for (const row of rows) {
    if (row.error) {
      resolved.push(row);
      continue;
    }

    try {
      const card = await resolveCardForImport({
        cardId: row.cardId,
        setId: row.setId,
        number: row.number,
        name: row.name,
      });

      if (!card) {
        resolved.push({
          ...row,
          error: "could not resolve card via TCGdex (try card_id or set_id+number)",
        });
        continue;
      }

      resolved.push({
        ...row,
        resolvedCardId: card.id,
        resolvedName: card.name,
      });
    } catch (error) {
      resolved.push({
        ...row,
        error: error instanceof Error ? error.message : "resolve failed",
      });
    }
  }

  return resolved;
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
  const mode = body?.mode === "commit" ? "commit" : "preview";
  const csvText = typeof body?.csv === "string" ? body.csv : "";

  if (!csvText.trim()) {
    return NextResponse.json({ error: "CSV text required" }, { status: 400 });
  }

  let rows: ParsedImportRow[];
  try {
    rows = parseCollectionCsv(csvText);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid CSV" },
      { status: 400 },
    );
  }

  const resolved = await resolveRows(rows);
  const okRows = resolved.filter((r) => r.resolvedCardId && !r.error);
  const errorRows = resolved.filter((r) => r.error);

  if (mode === "preview") {
    return NextResponse.json({
      mode,
      total: resolved.length,
      matched: okRows.length,
      errors: errorRows.length,
      rows: resolved,
    });
  }

  if (okRows.length === 0) {
    return NextResponse.json(
      { error: "No valid rows to import", rows: resolved },
      { status: 400 },
    );
  }

  let imported = 0;
  for (const row of okRows) {
    const cardId = row.resolvedCardId!;

    try {
      await ensureCardInDb(cardId);
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : `Failed to sync card ${cardId}`,
        },
        { status: 500 },
      );
    }

    const { data: existing, error: findError } = await supabase
      .from(tables.collectionItems)
      .select("id, quantity")
      .eq("user_id", user.id)
      .eq("card_id", cardId)
      .eq("location", row.location)
      .maybeSingle();

    if (findError) {
      return NextResponse.json({ error: findError.message }, { status: 500 });
    }

    if (existing) {
      const { error } = await supabase
        .from(tables.collectionItems)
        .update({
          quantity: existing.quantity + row.quantity,
          notes: row.notes ?? null,
        })
        .eq("id", existing.id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    } else {
      const { error } = await supabase.from(tables.collectionItems).insert({
        user_id: user.id,
        card_id: cardId,
        quantity: row.quantity,
        location: row.location,
        notes: row.notes ?? null,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }
    imported += 1;
  }

  return NextResponse.json({
    mode: "commit",
    imported,
    skipped: errorRows.length,
    rows: resolved,
  });
}
