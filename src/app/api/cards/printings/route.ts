import { NextResponse } from "next/server";

import { findPrintings } from "@/lib/cards/printings";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const name = (new URL(request.url).searchParams.get("name") ?? "").trim().slice(0, 80);
  if (name.length < 2) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  try {
    return NextResponse.json({ data: await findPrintings(name) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn't load printings" },
      { status: 502 },
    );
  }
}
