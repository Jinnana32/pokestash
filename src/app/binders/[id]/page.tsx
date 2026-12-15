import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BinderViewer } from "@/components/binders/binder-viewer";
import { BINDER_DETAIL_SELECT } from "@/lib/binders/queries";
import { tables } from "@/lib/db/tables";
import { createClient } from "@/lib/supabase/server";
import type { BinderWithPages } from "@/lib/types/database";

const UUID_RE = /^[0-9a-f-]{36}$/i;

// RLS returns nothing for private binders unless the viewer is the owner.
const loadBinder = cache(async (id: string) => {
  if (!UUID_RE.test(id)) return { binder: null, userId: null };
  const supabase = await createClient();
  const [{ data: claims }, { data }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from(tables.binders).select(BINDER_DETAIL_SELECT).eq("id", id).maybeSingle(),
  ]);
  return {
    binder: (data as unknown as BinderWithPages | null) ?? null,
    userId: claims?.claims?.sub ?? null,
  };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { binder } = await loadBinder(id);
  if (!binder) return { title: "Binder not found · Pokestash" };
  return {
    title: `${binder.name} · Pokestash`,
    description: binder.description ?? undefined,
    robots: binder.visibility === "public" ? undefined : { index: false },
  };
}

export default async function BinderViewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { binder, userId } = await loadBinder(id);
  if (!binder) notFound();

  return <BinderViewer binder={binder} isOwner={binder.user_id === userId} />;
}
