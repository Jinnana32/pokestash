"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CardPrinting } from "@/lib/cards/printings";
import type { ParsedImport } from "@/lib/decks/import-types";
import type { LimitlessCardEntry } from "@/lib/limitless/client";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";

async function readJson<T>(res: Response, fallback: string): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? fallback);
  return body.data as T;
}

export function useParseImport() {
  return useMutation({
    mutationFn: async (input: string) =>
      readJson<ParsedImport>(
        await fetch("/api/decks/import/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input }),
        }),
        "Couldn't read that decklist",
      ),
  });
}

export function useCardPrintings(name: string, enabled: boolean) {
  return useQuery({
    queryKey: ["cards", "printings", name.toLowerCase()],
    queryFn: async () =>
      readJson<CardPrinting[]>(
        await fetch(`/api/cards/printings?name=${encodeURIComponent(name)}`),
        "Couldn't load printings",
      ),
    enabled: enabled && name.trim().length >= 2,
    staleTime: 60 * 60 * 1000,
  });
}

export function useCreateDeckFromCards() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      format: DeckFormat;
      cards: { cardId: string; quantity: number }[];
      addToCollection?: { location: CollectionLocation };
    }) =>
      readJson<{
        deckId: string;
        unresolved: LimitlessCardEntry[];
        addedToCollection: number;
        collectionError: string | null;
      }>(
        await fetch("/api/decks/from-list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
        "Couldn't create deck",
      ),
    onSuccess: (_data, input) => {
      void queryClient.invalidateQueries({ queryKey: ["decks"] });
      if (input.addToCollection) void queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
  });
}
