"use client";

import { useQuery } from "@tanstack/react-query";

import type { CardDetails } from "@/lib/cards/details";

export function useCardDetails(cardId: string | null) {
  return useQuery({
    queryKey: ["cards", "details", cardId],
    queryFn: async () => {
      const res = await fetch(`/api/cards/${encodeURIComponent(cardId!)}/details`);
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Couldn't load card details");
      return body.data as CardDetails;
    },
    enabled: !!cardId,
    staleTime: 60 * 60 * 1000,
    placeholderData: (previous) => previous,
  });
}
