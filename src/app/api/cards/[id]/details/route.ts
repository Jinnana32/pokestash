import { NextResponse } from "next/server";

import { getCardDetails } from "@/lib/cards/details";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    return NextResponse.json({ data: await getCardDetails(id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Couldn't load card details";
    const status = message === "Invalid card id" ? 400 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
