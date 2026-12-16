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
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-4">
        <Link
          href={signedIn ? "/collection" : "/login"}
          className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
        >
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            PS
          </span>
          <span className="hidden sm:inline">Pokestash</span>
        </Link>

        {signedIn ? (
          <nav
            className="flex min-w-0 flex-1 items-center justify-center gap-0.5 sm:justify-start sm:gap-1"
            aria-label="Main"
          >
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "inline-flex min-w-0 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm",
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )}
                >
                  <Icon className="hidden size-3.5 sm:inline" aria-hidden />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {email ? (
            <span className="hidden text-xs text-muted-foreground md:inline">
              {email}
            </span>
          ) : null}
          {signedIn ? (
            <Button variant="ghost" size="sm" className="px-2 sm:px-3" onClick={signOut}>
              <LogOut className="hidden size-3.5 sm:inline" aria-hidden />
              <span>Sign out</span>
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
