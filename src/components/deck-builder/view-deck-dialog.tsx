"use client";

import { useMemo } from "react";
import Image from "next/image";
import { Download, Layers3, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeckCards } from "@/hooks/use-decks";
import {
  deckCounts,
  exportDecklistText,
  sortDeckCardsForView,
} from "@/lib/decks/export";
import { DECK_SIZE } from "@/lib/decks/status";
import type { DeckCardWithCard } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function ViewDeckDialog({
  deckId,
  deckName,
  coverUrl,
  open,
  onOpenChange,
}: {
  deckId: string | null;
  deckName: string;
  coverUrl?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: cards, isLoading, error } = useDeckCards(open && deckId ? deckId : "");
  const sorted = useMemo(
    () => sortDeckCardsForView(cards ?? []),
    [cards],
  );
  const counts = useMemo(() => deckCounts(sorted), [sorted]);

  function exportList() {
    if (!sorted.length) {
      toast.error("This deck has no cards to export");
      return;
    }
    void navigator.clipboard.writeText(exportDecklistText(sorted));
    toast.success("Decklist copied");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90dvh] max-w-[calc(100%-1rem)] flex-col gap-3 overflow-hidden p-0 sm:max-w-4xl"
        showCloseButton
      >
        <DialogHeader className="shrink-0 space-y-0 border-b px-4 py-3 pr-12 text-left">
          <div className="flex flex-wrap items-center gap-3">
            <span className="relative h-10 w-8 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-foreground/10">
              {coverUrl ? (
                <Image
                  src={coverUrl}
                  alt=""
                  fill
                  sizes="32px"
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <span className="flex h-full items-center justify-center text-muted-foreground">
                  <Layers3 className="size-4" />
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-base font-semibold">
                {deckName}
              </DialogTitle>
              <DialogDescription className="text-xs tabular-nums">
                {counts.total}/{DECK_SIZE} Cards
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={exportList}
              disabled={!sorted.length}
            >
              <Download className="size-3.5" />
              Export
            </Button>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading cards…
            </div>
          ) : error ? (
            <p className="py-16 text-center text-sm text-destructive">
              {error.message}
            </p>
          ) : !sorted.length ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              This deck is empty.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
              {sorted.map((row) => (
                <ViewDeckCard key={row.id} row={row} />
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ViewDeckCard({ row }: { row: DeckCardWithCard }) {
  const card = row.cards;
  return (
    <li className="relative list-none">
      <div
        className={cn(
          "relative aspect-[245/342] overflow-hidden rounded-md bg-muted shadow-sm ring-1 ring-foreground/10",
        )}
        title={card.name}
      >
        {card.image_small ? (
          <Image
            src={card.image_small}
            alt={card.name}
            fill
            sizes="120px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <span className="flex h-full items-center justify-center p-1 text-center text-[10px] font-medium">
            {card.name}
          </span>
        )}
        <span
          aria-label={`Quantity ${row.quantity}`}
          className="absolute bottom-1 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full bg-white text-xs font-bold text-zinc-900 shadow-md ring-1 ring-black/10 tabular-nums"
        >
          {row.quantity}
        </span>
      </div>
    </li>
  );
}
