"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { tables } from "@/lib/db/tables";
import type {
  CollectionItemWithCard,
  CollectionLocation,
} from "@/lib/types/database";

export type CollectionFilters = {
  location?: CollectionLocation | "all";
  setId?: string;
  q?: string;
};

export function useCollection(filters: CollectionFilters = {}) {
  const { location = "all", setId, q = "" } = filters;

  return useQuery({
    queryKey: ["collection", filters],
    queryFn: async () => {
      const supabase = createClient();
      let query = supabase
        .from(tables.collectionItems)
        .select(
          "*, cards:card_id (*, sets:set_id ( id, name, series, symbol_url, ptcgo_code ))",
        )
        .order("updated_at", { ascending: false });

      if (location !== "all") {
        query = query.eq("location", location);
      }

      const { data, error } = await query;
      if (error) throw error;

      let items = data as CollectionItemWithCard[];

      if (setId) {
        items = items.filter((item) => item.cards?.set_id === setId);
      }

      const trimmed = q.trim().toLowerCase();
      if (trimmed) {
        items = items.filter((item) => {
          const card = item.cards;
          return (
            card?.name?.toLowerCase().includes(trimmed) ||
            card?.number?.toLowerCase().includes(trimmed) ||
            card?.id?.toLowerCase().includes(trimmed) ||
            card?.rarity?.toLowerCase().includes(trimmed)
          );
        });
      }

      return items;
    },
  });
}

export function useOwnedQuantityMap() {
  return useQuery({
    queryKey: ["collection", "qty-map"],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.collectionItems)
        .select("card_id, quantity");
      if (error) throw error;

      const map = new Map<string, number>();
      for (const row of data ?? []) {
        map.set(row.card_id, (map.get(row.card_id) ?? 0) + row.quantity);
      }
      return map;
    },
  });
}

type UpsertInput = {
  cardId: string;
  quantity: number;
  location: CollectionLocation;
  notes?: string;
};

export function useUpsertCollectionItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ cardId, quantity, location, notes }: UpsertInput) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      if (quantity <= 0) {
        const { error } = await supabase
          .from(tables.collectionItems)
          .delete()
          .eq("user_id", user.id)
          .eq("card_id", cardId)
          .eq("location", location);
        if (error) throw error;
        return null;
      }

      const { data: existing, error: findError } = await supabase
        .from(tables.collectionItems)
        .select("id, quantity")
        .eq("user_id", user.id)
        .eq("card_id", cardId)
        .eq("location", location)
        .maybeSingle();
      if (findError) throw findError;

      if (existing) {
        const { data, error } = await supabase
          .from(tables.collectionItems)
          .update({ quantity, notes: notes ?? null })
          .eq("id", existing.id)
          .select()
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await supabase
        .from(tables.collectionItems)
        .insert({
          user_id: user.id,
          card_id: cardId,
          quantity,
          location,
          notes: notes ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update collection");
    },
  });
}

async function ensureCard(cardId: string) {
  const res = await fetch("/api/cards/ensure", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cardId }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to sync card");
  return json.data as { id: string; name: string };
}

export function useAddToCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      cardId,
      quantity = 1,
      location = "binder",
    }: {
      cardId: string;
      quantity?: number;
      location?: CollectionLocation;
    }) => {
      await ensureCard(cardId);

      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      const { data: existing, error: findError } = await supabase
        .from(tables.collectionItems)
        .select("id, quantity")
        .eq("user_id", user.id)
        .eq("card_id", cardId)
        .eq("location", location)
        .maybeSingle();
      if (findError) throw findError;

      if (existing) {
        const { error } = await supabase
          .from(tables.collectionItems)
          .update({ quantity: existing.quantity + quantity })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(tables.collectionItems).insert({
          user_id: user.id,
          card_id: cardId,
          quantity,
          location,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["collection"] });
      toast.success("Added to collection");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to add card");
    },
  });
}

export function useDeleteCollectionItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = createClient();
      const { error } = await supabase
        .from(tables.collectionItems)
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["collection"] });
      toast.success("Removed from collection");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to remove card");
    },
  });
}
