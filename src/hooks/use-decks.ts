"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { tables } from "@/lib/db/tables";
import { createClient } from "@/lib/supabase/client";
import type {
  CardWithSet,
  DeckCardWithCard,
  DeckFormat,
  DeckRow,
} from "@/lib/types/database";

export type DeckSummary = DeckRow & {
  card_count: number;
  /** Art to show when no cover is chosen: the deck's most-played Pokémon. */
  fallback_cover: string | null;
  /** Copies required per card id, for collection gap checks on the decks page. */
  card_quantities: { card_id: string; quantity: number }[];
};

type DeckListRow = DeckRow & {
  deck_cards: {
    card_id: string;
    quantity: number;
    cards: Pick<CardWithSet, "supertype" | "image_small" | "image_large"> | null;
  }[];
};

export function pickFallbackCover(rows: DeckListRow["deck_cards"]) {
  const withArt = rows.filter((r) => r.cards?.image_large || r.cards?.image_small);
  const pokemon = withArt.filter((r) => /pok[eé]mon/i.test(r.cards!.supertype));
  const best = (pokemon.length ? pokemon : withArt).sort((a, b) => b.quantity - a.quantity)[0];
  return best ? (best.cards!.image_large ?? best.cards!.image_small) : null;
}

export function useDecks() {
  return useQuery({
    queryKey: ["decks"],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.decks)
        .select(
          "*, deck_cards:pokestash_deck_cards(card_id, quantity, cards:card_id(supertype, image_small, image_large))",
        )
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data as unknown as DeckListRow[]).map<DeckSummary>(
        ({ deck_cards, ...deck }) => ({
          ...deck,
          card_count: deck_cards.reduce((sum, r) => sum + r.quantity, 0),
          fallback_cover: pickFallbackCover(deck_cards),
          card_quantities: deck_cards.map((r) => ({
            card_id: r.card_id,
            quantity: r.quantity,
          })),
        }),
      );
    },
  });
}

export function useDeck(deckId: string) {
  return useQuery({
    queryKey: ["decks", deckId],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.decks)
        .select("*")
        .eq("id", deckId)
        .single();
      if (error) throw error;
      return data as DeckRow;
    },
    enabled: Boolean(deckId),
  });
}

export function useDeckCards(deckId: string) {
  return useQuery({
    queryKey: ["decks", deckId, "cards"],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.deckCards)
        .select(
          "*, cards:card_id (*, sets:set_id ( id, name, series, symbol_url, ptcgo_code ))",
        )
        .eq("deck_id", deckId);
      if (error) throw error;
      return data as DeckCardWithCard[];
    },
    enabled: Boolean(deckId),
  });
}

export function useCreateDeck() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      name,
      format = "standard",
    }: {
      name: string;
      format?: DeckFormat;
    }) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      const { data, error } = await supabase
        .from(tables.decks)
        .insert({ user_id: user.id, name, format })
        .select()
        .single();
      if (error) throw error;
      return data as DeckRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useUpdateDeck(deckId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (patch: {
      name?: string;
      format?: DeckFormat;
      cover_image_url?: string | null;
    }) => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.decks)
        .update(patch)
        .eq("id", deckId)
        .select()
        .single();
      if (error) throw error;
      return data as DeckRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      queryClient.invalidateQueries({ queryKey: ["decks", deckId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteDeck() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (deckId: string) => {
      const supabase = createClient();
      const { error } = await supabase
        .from(tables.decks)
        .delete()
        .eq("id", deckId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      toast.success("Deck deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDuplicateDeck() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (deckId: string) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      const { data: deck, error: deckError } = await supabase
        .from(tables.decks)
        .select("*")
        .eq("id", deckId)
        .single();
      if (deckError) throw deckError;

      const { data: cards, error: cardsError } = await supabase
        .from(tables.deckCards)
        .select("card_id, quantity")
        .eq("deck_id", deckId);
      if (cardsError) throw cardsError;

      const { data: created, error: createError } = await supabase
        .from(tables.decks)
        .insert({
          user_id: user.id,
          name: `${deck.name} (copy)`,
          format: deck.format,
          cover_image_url: deck.cover_image_url,
        })
        .select()
        .single();
      if (createError) throw createError;

      if (cards?.length) {
        const { error: insertError } = await supabase.from(tables.deckCards).insert(
          cards.map((c) => ({
            deck_id: created.id,
            card_id: c.card_id,
            quantity: c.quantity,
          })),
        );
        if (insertError) throw insertError;
      }

      return created as DeckRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["decks"] });
      toast.success("Deck duplicated");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

function isBasicEnergy(name: string, subtypes: string[] | null) {
  if (subtypes?.includes("Basic")) {
    return name.toLowerCase().includes("energy");
  }
  return /^(basic )?(grass|fire|water|lightning|psychic|fighting|darkness|metal|fairy|dragon|colorless) energy$/i.test(
    name,
  );
}

export function maxCopiesForCard(card: {
  name: string;
  subtypes: string[] | null;
  supertype: string;
}) {
  if (card.supertype === "Energy" && isBasicEnergy(card.name, card.subtypes)) {
    return 99;
  }
  return 4;
}

type SetQtyArgs = {
  cardId: string;
  quantity: number;
  /** Only needed when inserting a brand-new deck card from search */
  ensureCard?: boolean;
  cardMeta?: {
    name: string;
    subtypes: string[] | null;
    supertype: string;
  };
  /** Optional card payload for optimistic insert */
  cardPreview?: CardWithSet;
};

export function useSetDeckCardQuantity(deckId: string) {
  const queryClient = useQueryClient();
  const cardsKey = ["decks", deckId, "cards"] as const;

  return useMutation({
    mutationFn: async ({
      cardId,
      quantity,
      cardMeta,
      ensureCard = false,
    }: SetQtyArgs) => {
      const supabase = createClient();

      if (quantity <= 0) {
        const { error } = await supabase
          .from(tables.deckCards)
          .delete()
          .eq("deck_id", deckId)
          .eq("card_id", cardId);
        if (error) throw error;
        return;
      }

      if (cardMeta) {
        const max = maxCopiesForCard(cardMeta);
        if (quantity > max) {
          throw new Error(`Max ${max} copies of ${cardMeta.name}`);
        }
      }

      // Only hydrate from TCGdex when first adding a card not yet in DB/deck
      if (ensureCard) {
        const ensureRes = await fetch("/api/cards/ensure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardId }),
        });
        const ensureJson = await ensureRes.json();
        if (!ensureRes.ok) {
          throw new Error(ensureJson.error || "Failed to sync card");
        }
      }

      const { data: existing, error: findError } = await supabase
        .from(tables.deckCards)
        .select("id")
        .eq("deck_id", deckId)
        .eq("card_id", cardId)
        .maybeSingle();
      if (findError) throw findError;

      if (existing) {
        const { error } = await supabase
          .from(tables.deckCards)
          .update({ quantity })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(tables.deckCards).insert({
          deck_id: deckId,
          card_id: cardId,
          quantity,
        });
        if (error) throw error;
      }

      // Fire-and-forget timestamp bump — don't block UI
      void supabase
        .from(tables.decks)
        .update({ updated_at: new Date().toISOString() })
        .eq("id", deckId);
    },
    onMutate: async ({ cardId, quantity, cardPreview }) => {
      await queryClient.cancelQueries({ queryKey: cardsKey });
      const previous = queryClient.getQueryData<DeckCardWithCard[]>(cardsKey);

      queryClient.setQueryData<DeckCardWithCard[]>(cardsKey, (old = []) => {
        const idx = old.findIndex((row) => row.card_id === cardId);

        if (quantity <= 0) {
          return old.filter((row) => row.card_id !== cardId);
        }

        if (idx >= 0) {
          const next = [...old];
          next[idx] = { ...next[idx], quantity };
          return next;
        }

        if (!cardPreview) return old;

        const optimistic: DeckCardWithCard = {
          id: `optimistic-${cardId}`,
          deck_id: deckId,
          card_id: cardId,
          quantity,
          cards: cardPreview,
        };
        return [...old, optimistic];
      });

      return { previous };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(cardsKey, context.previous);
      }
      toast.error(error.message);
    },
    onSettled: () => {
      // Soft refresh — don't await; optimistic UI already updated
      void queryClient.invalidateQueries({ queryKey: cardsKey });
      void queryClient.invalidateQueries({ queryKey: ["decks"] });
    },
  });
}
