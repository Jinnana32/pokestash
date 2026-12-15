"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { draftToPayload, type BinderDraft } from "@/lib/binders/draft";
import { BINDER_DETAIL_SELECT } from "@/lib/binders/queries";
import { tables } from "@/lib/db/tables";
import { createClient } from "@/lib/supabase/client";
import type {
  BinderRow,
  BinderSummary,
  BinderVisibility,
  BinderWithPages,
} from "@/lib/types/database";

async function requireUser() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

export function useBinders() {
  return useQuery({
    queryKey: ["binders"],
    queryFn: async () => {
      const { supabase, user } = await requireUser();
      // Public binders from other users are readable too, so scope to owner.
      const { data, error } = await supabase
        .from(tables.binders)
        .select("*, pages:pokestash_binder_pages(id, slots:pokestash_binder_slots(id))")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });
      if (error) throw error;

      type Row = BinderRow & { pages: { id: string; slots: { id: string }[] }[] };
      return (data as unknown as Row[]).map<BinderSummary>(
        ({ pages, ...binder }) => ({
          ...binder,
          page_count: pages.length,
          card_count: pages.reduce((sum, p) => sum + p.slots.length, 0),
        }),
      );
    },
  });
}

export function useBinder(binderId: string) {
  return useQuery({
    queryKey: ["binders", binderId],
    enabled: Boolean(binderId),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(tables.binders)
        .select(BINDER_DETAIL_SELECT)
        .eq("id", binderId)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as BinderWithPages | null) ?? null;
    },
  });
}

/** How many copies of each card the user has placed in binders other than `excludeBinderId`. */
export function useBinderCardUsage(excludeBinderId?: string) {
  return useQuery({
    queryKey: ["binders", "usage", excludeBinderId ?? null],
    queryFn: async () => {
      const { supabase, user } = await requireUser();
      const { data, error } = await supabase
        .from(tables.binders)
        .select("id, pages:pokestash_binder_pages(slots:pokestash_binder_slots(card_id))")
        .eq("user_id", user.id);
      if (error) throw error;

      type Row = { id: string; pages: { slots: { card_id: string }[] }[] };
      const usage = new Map<string, number>();
      for (const binder of data as unknown as Row[]) {
        if (binder.id === excludeBinderId) continue;
        for (const page of binder.pages) {
          for (const slot of page.slots) {
            usage.set(slot.card_id, (usage.get(slot.card_id) ?? 0) + 1);
          }
        }
      }
      return usage;
    },
  });
}

export function useCreateBinder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      description?: string;
      visibility?: BinderVisibility;
      coverImageUrl?: string | null;
    }) => {
      const { supabase, user } = await requireUser();
      const displayName =
        (typeof user.user_metadata?.display_name === "string" &&
          user.user_metadata.display_name) ||
        user.email?.split("@")[0] ||
        null;

      const { data, error } = await supabase
        .from(tables.binders)
        .insert({
          user_id: user.id,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          visibility: input.visibility ?? "private",
          cover_image_url: input.coverImageUrl ?? null,
          owner_display_name: displayName,
        })
        .select()
        .single();
      if (error) throw error;

      const { error: pageError } = await supabase
        .from(tables.binderPages)
        .insert({ binder_id: data.id, page_order: 0, layout: "3x3" });
      if (pageError) throw pageError;

      return data as BinderRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["binders"] });
      toast.success("Binder created");
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useUpdateBinder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      binderId,
      patch,
    }: {
      binderId: string;
      patch: Partial<
        Pick<BinderRow, "name" | "description" | "visibility" | "cover_image_url">
      >;
    }) => {
      const supabase = createClient();
      const { error } = await supabase
        .from(tables.binders)
        .update(patch)
        .eq("id", binderId);
      if (error) throw error;
    },
    onSuccess: (_data, { binderId }) => {
      queryClient.invalidateQueries({ queryKey: ["binders"] });
      queryClient.invalidateQueries({ queryKey: ["binders", binderId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteBinder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (binderId: string) => {
      const supabase = createClient();
      const { error } = await supabase
        .from(tables.binders)
        .delete()
        .eq("id", binderId);
      if (error) throw error;
    },
    onMutate: async (binderId) => {
      await queryClient.cancelQueries({ queryKey: ["binders"], exact: true });
      const previous = queryClient.getQueryData<BinderSummary[]>(["binders"]);
      queryClient.setQueryData<BinderSummary[]>(["binders"], (old) =>
        old?.filter((b) => b.id !== binderId),
      );
      return { previous };
    },
    onError: (error: Error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["binders"], context.previous);
      }
      toast.error(error.message);
    },
    onSuccess: () => toast.success("Binder deleted"),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["binders"] });
    },
  });
}

/** Persists metadata + every page/slot in a single transaction. */
export function useSaveBinder(binderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (draft: BinderDraft) => {
      const supabase = createClient();
      const payload = draftToPayload(draft);
      const { error } = await supabase.rpc("pokestash_save_binder", {
        p_binder_id: binderId,
        p_binder: payload.binder,
        p_pages: payload.pages,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["binders"] });
    },
  });
}
