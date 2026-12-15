import { NextResponse } from "next/server";

import type { SearchFilterPayload } from "@/lib/cards/filters";
import { searchCards } from "@/lib/cards/tcgdex";
import { createClient } from "@/lib/supabase/server";

function parseFilters(raw: string | null): SearchFilterPayload | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as SearchFilterPayload;
    if (!parsed || typeof parsed !== "object") return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const setId = searchParams.get("set") ?? undefined;
  const limit = Number(searchParams.get("limit") ?? "48");
  const filters = parseFilters(searchParams.get("filters"));

  try {
    const cards = await searchCards(q, {
      setId: setId || undefined,
      limit: Number.isFinite(limit) ? limit : 48,
      filters,
    });
    return NextResponse.json({ data: cards });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Search failed" },
      { status: 500 },
    );
  }
}
