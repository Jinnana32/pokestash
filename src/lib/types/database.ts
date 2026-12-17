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
  cover_image_url: string | null;
  created_at: string;
  updated_at: string;
};

type DeckCardRow = {
  id: string;
  deck_id: string;
  card_id: string;
  quantity: number;
};

export type BinderVisibility = "private" | "unlisted" | "public";
export type BinderStatus = "draft" | "published";
export type SlotAvailability = "showcase" | "trade" | "sale";
export type BinderLayout = "3x3";

type BinderRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  owner_display_name: string | null;
  visibility: BinderVisibility;
  status: BinderStatus;
  created_at: string;
  updated_at: string;
};

type BinderPageRow = {
  id: string;
  binder_id: string;
  name: string | null;
  page_order: number;
  layout: BinderLayout;
  created_at: string;
  updated_at: string;
};

type BinderSlotRow = {
  id: string;
  page_id: string;
  card_id: string;
  slot_index: number;
  availability: SlotAvailability;
  created_at: string;
  updated_at: string;
};

export type CardHashRow = {
  card_id: string;
  image_url: string;
  card_dhash: string;
  art_phash: string;
  art_dhash: string;
  art_color: number[];
  art_layout: string;
  hash_version: number;
  computed_at: string;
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
      pokestash_binders: {
        Row: BinderRow;
        Insert: Partial<BinderRow> & Pick<BinderRow, "user_id" | "name">;
        Update: Partial<BinderRow>;
        Relationships: [];
      };
      pokestash_binder_pages: {
        Row: BinderPageRow;
        Insert: Partial<BinderPageRow> &
          Pick<BinderPageRow, "binder_id" | "page_order">;
        Update: Partial<BinderPageRow>;
        Relationships: [];
      };
      pokestash_binder_slots: {
        Row: BinderSlotRow;
        Insert: Partial<BinderSlotRow> &
          Pick<BinderSlotRow, "page_id" | "card_id" | "slot_index">;
        Update: Partial<BinderSlotRow>;
        Relationships: [];
      };
      pokestash_card_hashes: {
        Row: CardHashRow;
        Insert: Partial<CardHashRow> &
          Omit<CardHashRow, "computed_at">;
        Update: Partial<CardHashRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      pokestash_save_binder: {
        Args: { p_binder_id: string; p_binder: Json; p_pages: Json };
        Returns: string;
      };
    };
    Enums: {
      pokestash_collection_location: CollectionLocation;
      pokestash_deck_format: DeckFormat;
      pokestash_binder_visibility: BinderVisibility;
      pokestash_binder_status: BinderStatus;
      pokestash_slot_availability: SlotAvailability;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type {
  SetRow,
  CardRow,
  CollectionItemRow,
  DeckRow,
  DeckCardRow,
  BinderRow,
  BinderPageRow,
  BinderSlotRow,
};

export type CardWithSet = CardRow & {
  sets: Pick<
    SetRow,
    "id" | "name" | "series" | "symbol_url" | "ptcgo_code" | "release_date"
  > | null;
};

export type CollectionItemWithCard = CollectionItemRow & {
  cards: CardWithSet;
};

export type DeckCardWithCard = DeckCardRow & {
  cards: CardWithSet;
};

export type BinderSlotWithCard = BinderSlotRow & {
  cards: CardWithSet | null;
};

export type BinderPageWithSlots = BinderPageRow & {
  slots: BinderSlotWithCard[];
};

export type BinderWithPages = BinderRow & {
  pages: BinderPageWithSlots[];
};

export type BinderSummary = BinderRow & {
  page_count: number;
  card_count: number;
};
