"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOwnedQuantityMap } from "@/hooks/use-collection";
import { useDecks } from "@/hooks/use-decks";
import { completedDecks } from "@/lib/decks/status";
import { cn } from "@/lib/utils";

export function PlayDeckSwitcher({
  currentDeckId,
  currentDeckName,
  className,
  align = "end",
}: {
  currentDeckId: string;
  currentDeckName: string;
  className?: string;
  align?: "start" | "end";
}) {
  const router = useRouter();
  const { data: decks, isLoading: decksLoading } = useDecks();
  const { data: ownedMap, isLoading: ownedLoading } = useOwnedQuantityMap();
  const readyDecks = useMemo(
    () => completedDecks(decks ?? [], ownedMap),
    [decks, ownedMap],
  );
  const loading = decksLoading || ownedLoading;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Switch deck"
        className={cn(
          "ml-auto inline-flex h-7 w-fit max-w-[16rem] items-center gap-1.5 rounded-[min(var(--radius-md),12px)] border border-white/20 bg-transparent px-2.5 text-[0.8rem] text-[#E8EDF7] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#00E5FF]/50 data-popup-open:bg-white/10",
          className,
        )}
      >
        <span className="min-w-0 truncate">{currentDeckName}</span>
        <ChevronDown className="size-3.5 shrink-0 text-[#A6B0C2]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="z-[80] max-h-[min(24rem,var(--available-height))] w-64 min-w-56 border-0 bg-[#0B1220] p-1 text-white ring-1 ring-[#FF275E]/30"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[#A6B0C2]">Completed decks</DropdownMenuLabel>
          {loading ? (
            <p className="px-1.5 py-2 text-xs text-[#A6B0C2]">Loading decks…</p>
          ) : readyDecks.length === 0 ? (
            <p className="px-1.5 py-2 text-xs text-[#A6B0C2]">
              No completed decks yet. Finish a 60-card list and collect every copy.
            </p>
          ) : (
            readyDecks.map((deck) => {
              const current = deck.id === currentDeckId;
              return (
                <DropdownMenuItem
                  key={deck.id}
                  className={cn(
                    "cursor-pointer text-white focus:bg-white/10 focus:text-white",
                    current && "bg-white/8",
                  )}
                  onClick={() => {
                    if (!current) router.push(`/decks/${deck.id}/play`);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{deck.name}</span>
                  {current ? <Check className="size-3.5 text-[#00E5FF]" /> : null}
                </DropdownMenuItem>
              );
            })
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
