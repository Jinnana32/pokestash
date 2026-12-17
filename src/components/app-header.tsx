"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  KeyRound,
  Layers3,
  LogIn,
  LogOut,
  LayoutGrid,
  User,
} from "lucide-react";

import { PokeSashMark } from "@/components/brand/poke-sash-mark";
import { ZoroarkThemeSwitch } from "@/components/brand/zoroark-theme-switch";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
          className="flex shrink-0 items-center gap-2 font-heading font-semibold tracking-tight"
        >
          <PokeSashMark className="size-7" />
          <span className="hidden sm:inline">Poke Sash</span>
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
          <ZoroarkThemeSwitch />
          {signedIn ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="max-w-[14rem] px-2 sm:px-3"
                    aria-label="Account"
                  >
                    <User className="size-3.5" aria-hidden />
                    {email ? (
                      <span className="hidden truncate md:inline">{email}</span>
                    ) : (
                      <span className="hidden sm:inline">Account</span>
                    )}
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-52">
                {email ? (
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="truncate md:hidden">
                      {email}
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                ) : null}
                <DropdownMenuItem render={<Link href="/account/password" />}>
                  <KeyRound />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={signOut}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              size="sm"
              nativeButton={false}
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
