import { tables } from "@/lib/db/tables";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  fetchAllCards,
  fetchAllSets,
  mapCardToRow,
  mapSetToRow,
} from "./raritydb";

function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function syncCatalog() {
  const admin = createAdminClient();
  const sets = await fetchAllSets();
  const setRows = sets.map(mapSetToRow);

  for (const batch of chunk(setRows, 200)) {
    const { error } = await admin
      .from(tables.sets)
      .upsert(batch, { onConflict: "id" });
    if (error) throw new Error(`Set upsert failed: ${error.message}`);
  }

  const cards = await fetchAllCards();
  const cardRows = cards.map(mapCardToRow);

  for (const batch of chunk(cardRows, 200)) {
    const { error } = await admin
      .from(tables.cards)
      .upsert(batch, { onConflict: "id" });
    if (error) throw new Error(`Card upsert failed: ${error.message}`);
  }

  return {
    sets: setRows.length,
    cards: cardRows.length,
  };
}
