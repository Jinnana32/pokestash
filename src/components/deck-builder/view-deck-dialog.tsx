"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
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

const CARD_RATIO = 342 / 245;

type Fit = { cols: number; cardW: number; gap: number };

/** Largest card width whose grid still fits every unique card in the box. */
function fitGrid(count: number, width: number, height: number, gap: number): Fit {
  if (count <= 0 || width <= 0 || height <= 0) return { cols: 1, cardW: 0, gap };
  let best: Fit = { cols: count, cardW: 0, gap };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cardW = (width - gap * (cols - 1)) / cols;
    const cardH = cardW * CARD_RATIO;
    const totalH = rows * cardH + gap * (rows - 1);
    if (cardW > 0 && totalH <= height + 0.5 && cardW > best.cardW) {
      best = { cols, cardW, gap };
    }
  }
  if (best.cardW === 0) {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * (width / height) * CARD_RATIO)));
    const cardW = Math.max(24, (width - gap * (cols - 1)) / cols);
    return { cols, cardW, gap };
  }
  return best;
}

function FitDeckGrid({ cards }: { cards: DeckCardWithCard[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ cols: 6, cardW: 0, gap: 6 });

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const gap = window.matchMedia("(min-width: 640px)").matches ? 10 : 4;
      setFit(fitGrid(cards.length, el.clientWidth, el.clientHeight, gap));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [cards.length]);

  return (
    <div ref={boxRef} className="flex h-full min-h-0 w-full items-center justify-center overflow-hidden">
      {fit.cardW > 0 ? (
        <ul
          className="grid"
          style={{
            gap: fit.gap,
            gridTemplateColumns: `repeat(${fit.cols}, ${fit.cardW}px)`,
          }}
        >
          {cards.map((row) => (
            <ViewDeckCard key={row.id} row={row} compact={fit.cardW < 72} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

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
        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[96dvh] sm:max-h-[96dvh] sm:w-[min(98vw,90rem)] sm:max-w-[min(98vw,90rem)] sm:rounded-xl"
        showCloseButton
      >
        <DialogHeader className="shrink-0 space-y-0 border-b px-3 py-2 pr-10 text-left sm:px-4 sm:py-3 sm:pr-12">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="relative hidden h-10 w-8 shrink-0 overflow-hidden rounded-md bg-muted ring-1 ring-foreground/10 sm:block">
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
              <DialogTitle className="truncate text-sm font-semibold sm:text-base">
                {deckName}
              </DialogTitle>
              <DialogDescription className="text-[11px] tabular-nums sm:text-xs">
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
              <span className="hidden sm:inline">Export</span>
            </Button>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden px-1.5 py-1.5 sm:px-3 sm:py-2">
          {isLoading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading cards…
            </div>
          ) : error ? (
            <p className="flex h-full items-center justify-center text-center text-sm text-destructive">
              {error.message}
            </p>
          ) : !sorted.length ? (
            <p className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
              This deck is empty.
            </p>
          ) : (
            <FitDeckGrid cards={sorted} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ViewDeckCard({
  row,
  compact,
}: {
  row: DeckCardWithCard;
  compact: boolean;
}) {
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
            sizes="220px"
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
          className={cn(
            "absolute left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full bg-white font-bold text-zinc-900 shadow-md ring-1 ring-black/10 tabular-nums",
            compact
              ? "bottom-0.5 size-4 text-[9px]"
              : "bottom-1.5 size-7 text-sm",
          )}
        >
          {row.quantity}
        </span>
      </div>
    </li>
  );
}
