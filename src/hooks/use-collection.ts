"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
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

export const COLLECTION_PAGE_SIZE = 48;

export type CollectionPage = {
  items: CollectionItemWithCard[];
  nextOffset?: number;
  totalRowCount: number | null;
};

const COLLECTION_SELECT =
  "*, cards:card_id (*, sets:set_id ( id, name, series, symbol_url, ptcgo_code, release_date ))";

export function filterCollectionItemsBySearch(
  items: CollectionItemWithCard[],
  q: string,
) {
  const trimmed = q.trim().toLowerCase();
  if (!trimmed) return items;
  return items.filter((item) => {
    const card = item.cards;
    return (
      card?.name?.toLowerCase().includes(trimmed) ||
      card?.number?.toLowerCase().includes(trimmed) ||
      card?.id?.toLowerCase().includes(trimmed) ||
      card?.rarity?.toLowerCase().includes(trimmed)
    );
  });
}

export function useCollectionInfinite(
  filters: Pick<CollectionFilters, "location"> = {},
) {
  const { location = "all" } = filters;

  return useInfiniteQuery({
    queryKey: ["collection", "infinite", { location }],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const offset = pageParam as number;
      const supabase = createClient();
      let query = supabase
        .from(tables.collectionItems)
        .select(COLLECTION_SELECT, { count: offset === 0 ? "exact" : undefined })
        .order("updated_at", { ascending: false })
        .range(offset, offset + COLLECTION_PAGE_SIZE - 1);

      if (location !== "all") {
        query = query.eq("location", location);
      }

      const { data, error, count } = await query;
      if (error) throw error;

      const items = (data ?? []) as CollectionItemWithCard[];
      const nextOffset =
        items.length === COLLECTION_PAGE_SIZE
          ? offset + COLLECTION_PAGE_SIZE
          : undefined;

      return {
        items,
        nextOffset,
        totalRowCount: offset === 0 ? count : null,
      } satisfies CollectionPage;
    },
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });
}

export function useCollection(filters: CollectionFilters = {}) {
  const { location = "all", setId, q = "" } = filters;

  return useQuery({
    queryKey: ["collection", filters],
    queryFn: async () => {
      const supabase = createClient();
      let query = supabase
        .from(tables.collectionItems)
        .select(COLLECTION_SELECT)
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

      items = filterCollectionItemsBySearch(items, q);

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

function isFlatCollectionListKey(key: QueryKey) {
  return (
    Array.isArray(key) &&
    key[0] === "collection" &&
    key[1] !== "qty-map" &&
    key[1] !== "infinite"
  );
}

function isInfiniteCollectionKey(key: QueryKey) {
  return Array.isArray(key) && key[0] === "collection" && key[1] === "infinite";
}

function flattenCollectionPages(
  data: InfiniteData<CollectionPage> | undefined,
) {
  return data?.pages.flatMap((page) => page.items) ?? [];
}

function findCollectionRow(
  queryClient: QueryClient,
  cardId: string,
  location: CollectionLocation,
) {
  const flatQueries = queryClient.getQueriesData<CollectionItemWithCard[]>({
    predicate: (q) => isFlatCollectionListKey(q.queryKey),
  });
  for (const [, list] of flatQueries) {
    const row = list?.find(
      (item) => item.card_id === cardId && item.location === location,
    );
    if (row) return row;
  }

  const infiniteQueries = queryClient.getQueriesData<InfiniteData<CollectionPage>>({
    predicate: (q) => isInfiniteCollectionKey(q.queryKey),
  });
  for (const [, data] of infiniteQueries) {
    const row = flattenCollectionPages(data).find(
      (item) => item.card_id === cardId && item.location === location,
    );
    if (row) return row;
  }
  return undefined;
}

function patchCollectionCaches(
  queryClient: QueryClient,
  patch: (items: CollectionItemWithCard[]) => CollectionItemWithCard[],
) {
  queryClient.setQueriesData<CollectionItemWithCard[]>(
    { predicate: (q) => isFlatCollectionListKey(q.queryKey) },
    (old) => (old ? patch(old) : old),
  );

  queryClient.setQueriesData<InfiniteData<CollectionPage>>(
    { predicate: (q) => isInfiniteCollectionKey(q.queryKey) },
    (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          items: patch(page.items),
        })),
      };
    },
  );
}

function patchQtyMap(
  queryClient: QueryClient,
  cardId: string,
  delta: number,
) {
  queryClient.setQueryData<Map<string, number>>(["collection", "qty-map"], (old) => {
    const map = new Map(old ?? []);
    const next = (map.get(cardId) ?? 0) + delta;
    if (next <= 0) map.delete(cardId);
    else map.set(cardId, next);
    return map;
  });
}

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
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: ["collection"] });

      const previousFlat = queryClient.getQueriesData<CollectionItemWithCard[]>({
        predicate: (q) => isFlatCollectionListKey(q.queryKey),
      });
      const previousInfinite = queryClient.getQueriesData<
        InfiniteData<CollectionPage>
      >({
        predicate: (q) => isInfiniteCollectionKey(q.queryKey),
      });
      const previousQtyMap = queryClient.getQueryData<Map<string, number>>([
        "collection",
        "qty-map",
      ]);

      const existing = findCollectionRow(
        queryClient,
        vars.cardId,
        vars.location,
      );
      const qtyDelta = existing ? vars.quantity - existing.quantity : 0;

      patchCollectionCaches(queryClient, (items) => {
        const idx = items.findIndex(
          (item) =>
            item.card_id === vars.cardId && item.location === vars.location,
        );
        if (idx < 0) return items;
        if (vars.quantity <= 0) {
          return items.filter((_, i) => i !== idx);
        }
        const next = [...items];
        next[idx] = { ...next[idx], quantity: vars.quantity };
        return next;
      });

      if (qtyDelta !== 0) {
        patchQtyMap(queryClient, vars.cardId, qtyDelta);
      }

      return { previousFlat, previousInfinite, previousQtyMap };
    },
    onError: (error: Error, _vars, context) => {
      context?.previousFlat?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      context?.previousInfinite?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      if (context?.previousQtyMap) {
        queryClient.setQueryData(["collection", "qty-map"], context.previousQtyMap);
      }
      toast.error(error.message || "Failed to update collection");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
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
      quiet?: boolean;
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
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["collection"] });
      if (!vars.quiet) toast.success("Added to collection");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to add card");
    },
  });
}

export function useAddMissingToCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      items,
      location = "binder",
    }: {
      items: { cardId: string; quantity: number }[];
      location?: CollectionLocation;
    }) => {
      const copies = items.filter((item) => item.quantity > 0);
      if (!copies.length) return { added: 0 };

      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not signed in");

      const ids = [...new Set(copies.map((item) => item.cardId))];
      const { data: existing, error } = await supabase
        .from(tables.collectionItems)
        .select("id, card_id, quantity")
        .eq("user_id", user.id)
        .eq("location", location)
        .in("card_id", ids);
      if (error) throw error;

      const atLocation = new Map(
        (existing ?? []).map((row) => [row.card_id, row]),
      );
      let added = 0;
      const inserts: {
        user_id: string;
        card_id: string;
        quantity: number;
        location: CollectionLocation;
      }[] = [];

      for (const { cardId, quantity } of copies) {
        added += quantity;
        const row = atLocation.get(cardId);
        if (row) {
          const { error: updateError } = await supabase
            .from(tables.collectionItems)
            .update({ quantity: row.quantity + quantity })
            .eq("id", row.id);
          if (updateError) throw updateError;
        } else {
          inserts.push({
            user_id: user.id,
            card_id: cardId,
            quantity,
            location,
          });
        }
      }

      if (inserts.length) {
        const { error: insertError } = await supabase
          .from(tables.collectionItems)
          .insert(inserts);
        if (insertError) throw insertError;
      }

      return { added };
    },
    onSuccess: (data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["collection"] });
      if (!data.added) {
        toast.success("You already own every card in this list");
        return;
      }
      toast.success(
        `Added ${data.added} ${data.added === 1 ? "copy" : "copies"} to your ${vars.location}`,
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Couldn't add missing copies");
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
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["collection"] });

      const previousFlat = queryClient.getQueriesData<CollectionItemWithCard[]>({
        predicate: (q) => isFlatCollectionListKey(q.queryKey),
      });
      const previousInfinite = queryClient.getQueriesData<
        InfiniteData<CollectionPage>
      >({
        predicate: (q) => isInfiniteCollectionKey(q.queryKey),
      });
      const previousQtyMap = queryClient.getQueryData<Map<string, number>>([
        "collection",
        "qty-map",
      ]);

      let cardId: string | null = null;
      let removedQty = 0;

      patchCollectionCaches(queryClient, (items) => {
        const row = items.find((item) => item.id === id);
        if (row) {
          cardId = row.card_id;
          removedQty = row.quantity;
        }
        return items.filter((item) => item.id !== id);
      });

      if (cardId) {
        patchQtyMap(queryClient, cardId, -removedQty);
      }

      return { previousFlat, previousInfinite, previousQtyMap };
    },
    onError: (error: Error, _id, context) => {
      context?.previousFlat?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      context?.previousInfinite?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
      if (context?.previousQtyMap) {
        queryClient.setQueryData(["collection", "qty-map"], context.previousQtyMap);
      }
      toast.error(error.message || "Failed to remove card");
    },
    onSuccess: () => {
      toast.success("Removed from collection");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["collection"] });
    },
  });
}
