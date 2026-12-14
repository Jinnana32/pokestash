import { NextResponse } from "next/server";

import { syncCatalog } from "@/lib/cards/sync";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = process.env.CATALOG_SYNC_SECRET;
  const headerSecret = request.headers.get("x-catalog-sync-secret");

  if (secret) {
    if (headerSecret !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const result = await syncCatalog();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
