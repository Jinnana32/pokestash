"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  ArchetypeResult,
  ArchetypeSummary,
  LimitlessCardEntry,
  LimitlessDecklist,
  LimitlessPlayerResults,
  LimitlessPlayerSummary,
  LimitlessStanding,
  LimitlessTournament,
  OfficialDecklist,
} from "@/lib/limitless/client";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";

const STALE_TIME = 60 * 60 * 1000;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? "Request failed");
  return body.data as T;
}

export function useArchetypes(format: DeckFormat) {
  return useQuery({
    queryKey: ["meta", "archetypes", format, "recent"],
    queryFn: () => getJson<ArchetypeSummary[]>(`/api/meta/archetypes?format=${format}`),
    staleTime: STALE_TIME,
  });
}

export function useArchetypeResults(format: DeckFormat, archetypeId: string | null) {
  return useQuery({
    queryKey: ["meta", "archetypes", format, archetypeId, "results"],
    queryFn: () =>
      getJson<ArchetypeResult[]>(
        `/api/meta/archetypes/${encodeURIComponent(archetypeId!)}?format=${format}`,
      ),
    staleTime: STALE_TIME,
    enabled: !!archetypeId,
  });
}

export function useTournaments(format: DeckFormat) {
  return useQuery({
    queryKey: ["meta", "tournaments", format],
    queryFn: () => getJson<LimitlessTournament[]>(`/api/meta/tournaments?format=${format}`),
    staleTime: STALE_TIME,
  });
}

export function useTournamentStandings(tournamentId: string | null) {
  return useQuery({
    queryKey: ["meta", "tournaments", "standings", tournamentId, "all"],
    queryFn: () =>
      getJson<LimitlessStanding[]>(`/api/meta/tournaments/${encodeURIComponent(tournamentId!)}`),
    staleTime: STALE_TIME,
    enabled: !!tournamentId,
  });
}

export function usePlayers(format: DeckFormat, query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["meta", "players", format, q],
    queryFn: () =>
      getJson<LimitlessPlayerSummary[]>(
        `/api/meta/players?format=${format}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
      ),
    staleTime: STALE_TIME,
  });
}

export function usePlayerResults(format: DeckFormat, playerId: string | null) {
  return useQuery({
    queryKey: ["meta", "players", format, playerId, "results"],
    queryFn: () =>
      getJson<LimitlessPlayerResults>(
        `/api/meta/players/${encodeURIComponent(playerId!)}?format=${format}`,
      ),
    staleTime: STALE_TIME,
    enabled: !!playerId,
  });
}

export function useDecklist(listId: string | null) {
  return useQuery({
    queryKey: ["meta", "lists", listId, "images"],
    queryFn: () => getJson<OfficialDecklist>(`/api/meta/lists/${encodeURIComponent(listId!)}`),
    staleTime: Infinity,
    enabled: !!listId,
  });
}

export function useCreateDeckFromList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      format: DeckFormat;
      decklist: LimitlessDecklist;
      addToCollection?: { location: CollectionLocation };
    }) => {
      const res = await fetch("/api/decks/from-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Couldn't create deck");
      return body.data as {
        deckId: string;
        unresolved: LimitlessCardEntry[];
        addedToCollection: number;
        collectionError: string | null;
      };
    },
    onSuccess: (_data, input) => {
      void queryClient.invalidateQueries({ queryKey: ["decks"] });
      if (input.addToCollection) void queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
  });
}
