import { redirect } from "next/navigation";

import { BindersDashboard } from "@/components/binders/binders-dashboard";
import { createClient } from "@/lib/supabase/server";

export default async function BindersPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?next=/binders");

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6">
      <BindersDashboard />
    </div>
  );
}
