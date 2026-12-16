"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Layers3, LogIn, LogOut, LayoutGrid } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const links = [
  { href: "/collection", label: "Collection", icon: LayoutGrid },
  { href: "/decks", label: "Decks", icon: Layers3 },
  { href: "/binders", label: "Binders", icon: BookOpen },
];

export function AppHeader({
  email,
  signedIn = true,
}: {
  email?: string | null;
  signedIn?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const playtestMode = /^\/decks\/[^/]+\/play\/?$/.test(pathname);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (playtestMode) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-[color-mix(in_oklab,var(--background)_88%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link href={signedIn ? "/collection" : "/login"} className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            PS
          </span>
          <span className="hidden sm:inline">Pokestash</span>
        </Link>

        {signedIn ? (
          <nav className="flex items-center gap-1">
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition-colors sm:px-3",
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
          {email ? (
            <span className="hidden text-xs text-muted-foreground md:inline">
              {email}
            </span>
          ) : null}
          {signedIn ? (
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          ) : (
            <Button
              size="sm"
              render={
                <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
                  <LogIn className="size-3.5" />
                  Sign in
                </Link>
              }
            />
          )}
        </div>
      </div>
    </header>
  );
}
