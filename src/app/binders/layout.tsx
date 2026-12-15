import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

// Lives outside (app) so the shared viewer can render for signed-out visitors.
// Dashboard and editor pages enforce auth themselves.
export default async function BindersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  return (
    <div className="flex h-svh flex-col overflow-hidden">
      <AppHeader
        signedIn={Boolean(claims)}
        email={typeof claims?.email === "string" ? claims.email : null}
      />
      <main className="min-h-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
