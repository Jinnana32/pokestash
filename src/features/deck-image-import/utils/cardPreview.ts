import type { ImportCardPreview } from "@/lib/decks/import-types";
import { tcgLiveCode } from "@/lib/limitless/set-codes";
import type { CardWithSet } from "@/lib/types/database";

import type { IndexRow } from "../types/deckRecognition";

export function previewFromRow(row: IndexRow): ImportCardPreview {
  const [id, name, setId, number, supertype, imageSmall] = row;
  return {
    id,
    name,
    setId,
    setName: null,
    setCode: tcgLiveCode(setId) ?? setId.toUpperCase(),
    number,
    supertype,
    imageSmall,
  };
}

export function previewFromSearch(card: CardWithSet): ImportCardPreview {
  return {
    id: card.id,
    name: card.name,
    setId: card.set_id,
    setName: card.sets?.name ?? null,
    setCode: card.sets?.ptcgo_code ?? tcgLiveCode(card.set_id) ?? card.set_id.toUpperCase(),
    number: card.number,
    supertype: card.supertype,
    imageSmall: card.image_small,
  };
}
