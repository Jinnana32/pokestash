import { getCardById, type CatalogCard } from "@/lib/cards/tcgdex";
import { tables } from "@/lib/db/tables";
import { createAdminClient } from "@/lib/supabase/admin";

export async function ensureCardInDb(cardId: string): Promise<CatalogCard> {
  const mapped = await getCardById(cardId);
  if (!mapped) {
    throw new Error(`Card not found in TCGdex: ${cardId}`);
  }

  const admin = createAdminClient();

  const { error: setError } = await admin
    .from(tables.sets)
    .upsert(mapped._setUpsert, { onConflict: "id" });
  if (setError) throw new Error(`Set upsert failed: ${setError.message}`);

  const { error: cardError } = await admin
    .from(tables.cards)
    .upsert(mapped._cardUpsert, { onConflict: "id" });
  if (cardError) throw new Error(`Card upsert failed: ${cardError.message}`);

  return mapped;
}
