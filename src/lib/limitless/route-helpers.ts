import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import type { DeckFormat } from "@/lib/types/database";

export async function isSignedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return Boolean(data?.claims);
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function parseFormat(request: Request): DeckFormat {
  const format = new URL(request.url).searchParams.get("format");
  return format === "expanded" ? "expanded" : "standard";
}

export function upstreamError(error: unknown) {
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Limitless request failed" },
    { status: 502 },
  );
}
