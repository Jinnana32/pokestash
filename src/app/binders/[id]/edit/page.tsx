import { redirect } from "next/navigation";

import { BinderEditor } from "@/components/binders/binder-editor";
import { createClient } from "@/lib/supabase/server";

export default async function BinderEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect(`/login?next=/binders/${id}/edit`);

  return <BinderEditor binderId={id} userId={userId} />;
}
