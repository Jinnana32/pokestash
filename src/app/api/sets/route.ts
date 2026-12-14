import { NextResponse } from "next/server";

import { listSets } from "@/lib/cards/tcgdex";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sets = await listSets();
    return NextResponse.json({ data: sets });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to list sets" },
      { status: 500 },
    );
  }
}
