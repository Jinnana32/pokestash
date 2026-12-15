"use client";

import { useQuery } from "@tanstack/react-query";

import {
  filtersToQuery,
  hasActiveFilters,
  type CardFilters,
  type SearchFilterPayload,
} from "@/lib/cards/filters";
import type { CardWithSet, DeckFormat } from "@/lib/types/database";

export type OwnershipFilter = "all" | "owned" | "unowned";

export type CardSearchParams = {
  q?: string;
  setId?: string;
  rarity?: string;
  supertype?: string;
  format?: DeckFormat | "all";
  filters?: CardFilters;
  ownedIds?: string[];
  ownership?: OwnershipFilter;
  limit?: number;
};

export function useCardSearch(params: CardSearchParams) {
  const {
    q = "",
    setId,
    rarity,
    supertype,
    format = "all",
    filters,
    ownedIds,
    ownership = "all",
    limit = 48,
  } = params;

  const trimmed = q.trim();
  const filterPayload: SearchFilterPayload | undefined = filters
    ? filtersToQuery(filters)
    : undefined;
  const filtersActive = filters ? hasActiveFilters(filters) : false;
  const enabled =
    trimmed.length >= 2 || Boolean(setId) || filtersActive;

  return useQuery({
    queryKey: [
      "cards",
      "search",
      {
        q: trimmed,
        setId,
        limit,
        ownership,
        supertype,
        rarity,
        format,
        filters: filterPayload ?? null,
      },
    ],
    enabled,
    queryFn: async () => {
      if (ownership === "owned" && (!ownedIds || ownedIds.length === 0)) {
        return [] as CardWithSet[];
      }

      const url = new URL("/api/cards/search", window.location.origin);
      if (trimmed) url.searchParams.set("q", trimmed);
      if (setId) url.searchParams.set("set", setId);
      if (filterPayload && Object.keys(filterPayload).length > 0) {
        url.searchParams.set("filters", JSON.stringify(filterPayload));
      }
      url.searchParams.set("limit", String(limit));

      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Search failed");

      let cards = json.data as CardWithSet[];

      if (supertype) {
        cards = cards.filter((c) => c.supertype === supertype);
      }
      if (rarity) {
        cards = cards.filter((c) => c.rarity === rarity);
      }

      // Format in CardFilters is applied server-side (hydrated).
      // Legacy `format` param still filters client-side when set.
      if (format === "standard") {
        cards = cards.filter((c) => {
          const legal = c.legalities as Record<string, string> | null;
          return legal?.standard === "Legal";
        });
      } else if (format === "expanded") {
        cards = cards.filter((c) => {
          const legal = c.legalities as Record<string, string> | null;
          return legal?.expanded === "Legal";
        });
      }

      if (ownership !== "all") {
        const owned = new Set(ownedIds ?? []);
        cards = cards.filter((c) =>
          ownership === "owned" ? owned.has(c.id) : !owned.has(c.id),
        );
      }

      return cards;
    },
  });
}
