import { redirect } from "next/navigation";

import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect("/login");
  }

  return (
    <div className="flex h-svh flex-col overflow-hidden">
      <AppHeader email={typeof claims.email === "string" ? claims.email : null} />
      <main className="min-h-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
