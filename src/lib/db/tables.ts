/**
 * Prefixed table names so Poke Sash TCG can share a Supabase project safely.
 * Keep in sync with supabase/migrations/20260314000001_pokestash_prefixed.sql
 */
export const tables = {
  sets: "pokestash_sets",
  cards: "pokestash_cards",
  collectionItems: "pokestash_collection_items",
  decks: "pokestash_decks",
  deckCards: "pokestash_deck_cards",
  binders: "pokestash_binders",
  binderPages: "pokestash_binder_pages",
  binderSlots: "pokestash_binder_slots",
  cardHashes: "pokestash_card_hashes",
} as const;
