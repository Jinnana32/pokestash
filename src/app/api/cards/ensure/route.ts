import { NextResponse } from "next/server";

import { ensureCardInDb } from "@/lib/cards/ensure";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const cardId = typeof body?.cardId === "string" ? body.cardId : "";
  if (!cardId) {
    return NextResponse.json({ error: "cardId required" }, { status: 400 });
  }

  try {
    const card = await ensureCardInDb(cardId);
    return NextResponse.json({
      data: {
        id: card.id,
        name: card.name,
        set_id: card.set_id,
        number: card.number,
        rarity: card.rarity,
        image_small: card.image_small,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Ensure failed" },
      { status: 500 },
    );
  }
}
