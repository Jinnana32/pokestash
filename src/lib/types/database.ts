export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type CollectionLocation = "binder" | "stash" | "bulk";
export type DeckFormat = "standard" | "expanded";

type SetRow = {
  id: string;
  name: string;
  series: string | null;
  release_date: string | null;
  legalities: Json | null;
  symbol_url: string | null;
  logo_url: string | null;
  printed_total: number | null;
  total: number | null;
  ptcgo_code: string | null;
  updated_at: string;
};

type CardRow = {
  id: string;
  set_id: string;
  name: string;
  number: string;
  rarity: string | null;
  supertype: string;
  subtypes: string[] | null;
  types: string[] | null;
  regulation_mark: string | null;
  legalities: Json | null;
  artist: string | null;
  image_small: string | null;
  image_large: string | null;
  hp: string | null;
  evolves_from: string | null;
  updated_at: string;
};

type CollectionItemRow = {
  id: string;
  user_id: string;
  card_id: string;
  quantity: number;
  location: CollectionLocation;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type DeckRow = {
  id: string;
  user_id: string;
  name: string;
  format: DeckFormat;
  created_at: string;
  updated_at: string;
};

type DeckCardRow = {
  id: string;
  deck_id: string;
  card_id: string;
  quantity: number;
};

/**
 * Loose Database typing: table keys match runtime prefixed names.
 * Prefer `tables.*` helpers when querying.
 */
export type Database = {
  public: {
    Tables: {
      pokestash_sets: {
        Row: SetRow;
        Insert: Partial<SetRow> & Pick<SetRow, "id" | "name">;
        Update: Partial<SetRow>;
        Relationships: [];
      };
      pokestash_cards: {
        Row: CardRow;
        Insert: Partial<CardRow> &
          Pick<CardRow, "id" | "set_id" | "name" | "number" | "supertype">;
        Update: Partial<CardRow>;
        Relationships: [];
      };
      pokestash_collection_items: {
        Row: CollectionItemRow;
        Insert: Partial<CollectionItemRow> &
          Pick<CollectionItemRow, "user_id" | "card_id">;
        Update: Partial<CollectionItemRow>;
        Relationships: [];
      };
      pokestash_decks: {
        Row: DeckRow;
        Insert: Partial<DeckRow> & Pick<DeckRow, "user_id" | "name">;
        Update: Partial<DeckRow>;
        Relationships: [];
      };
      pokestash_deck_cards: {
        Row: DeckCardRow;
        Insert: Partial<DeckCardRow> &
          Pick<DeckCardRow, "deck_id" | "card_id">;
        Update: Partial<DeckCardRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      pokestash_collection_location: CollectionLocation;
      pokestash_deck_format: DeckFormat;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type { SetRow, CardRow, CollectionItemRow, DeckRow, DeckCardRow };

export type CardWithSet = CardRow & {
  sets: Pick<
    SetRow,
    "id" | "name" | "series" | "symbol_url" | "ptcgo_code"
  > | null;
};

export type CollectionItemWithCard = CollectionItemRow & {
  cards: CardWithSet;
};

export type DeckCardWithCard = DeckCardRow & {
  cards: CardWithSet;
};
