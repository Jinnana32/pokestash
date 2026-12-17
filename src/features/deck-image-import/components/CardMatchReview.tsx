"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { AlertTriangle, Check, Loader2, Minus, Plus, Replace, Search, Trash2 } from "lucide-react";

import { PrintingPicker } from "@/components/deck-builder/import-deck-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCardSearch } from "@/hooks/use-card-search";
import type { ImportCardPreview } from "@/lib/decks/import-types";
import { cn } from "@/lib/utils";

import type { ReviewItem } from "../services/deckReconstructor";
import type { Box, RecognizedCard } from "../types/deckRecognition";
import { previewFromSearch } from "../utils/cardPreview";

const STATUS: Record<ReviewItem["status"], { label: string; className: string }> = {
  matched: { label: "Matched", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200" },
  needs_review: { label: "Check card", className: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200" },
  quantity_review: { label: "Check quantity", className: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200" },
  unmatched: { label: "No match", className: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-200" },
  manual: { label: "Added", className: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-200" },
};

function CardThumb({ src, className, children }: { src?: string | null; className?: string; children?: ReactNode }) {
  return (
    <span className={cn("relative block h-[61px] w-11 shrink-0 overflow-hidden rounded-[3px] bg-muted", className)}>
      {src ? <Image src={src} alt="" fill sizes="44px" className="object-cover" unoptimized /> : children}
    </span>
  );
}

/** The detected card cut out of the uploaded image with CSS only. */
export function PosterCrop({
  src,
  box,
  imageWidth,
  imageHeight,
  className,
}: {
  src: string;
  box: Box;
  imageWidth: number;
  imageHeight: number;
  className?: string;
}) {
  const posX = imageWidth > box.w ? (box.x / (imageWidth - box.w)) * 100 : 0;
  const posY = imageHeight > box.h ? (box.y / (imageHeight - box.h)) * 100 : 0;
  return (
    <span
      role="img"
      aria-label="Card from your image"
      className={cn("block h-[61px] w-11 shrink-0 rounded-[3px] bg-muted bg-no-repeat", className)}
      style={{
        backgroundImage: `url("${src}")`,
        backgroundSize: `${(imageWidth / box.w) * 100}% ${(imageHeight / box.h) * 100}%`,
        backgroundPosition: `${posX}% ${posY}%`,
      }}
    />
  );
}

export function CardSearchPicker({
  suggestions,
  currentId,
  onChoose,
  trigger,
  title,
}: {
  suggestions: ImportCardPreview[];
  currentId?: string | null;
  onChoose: (card: ImportCardPreview) => void;
  trigger: ReactNode;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useCardSearch({ q: open ? query : "", limit: 24 });
  const results = query.trim().length >= 2 ? (search.data ?? []).map(previewFromSearch) : suggestions;

  function choose(card: ImportCardPreview) {
    onChoose(card);
    setOpen(false);
    setQuery("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger as React.ReactElement} />
      <PopoverContent side="bottom" align="end" className="w-80 p-1.5">
        <div className="px-1.5 pt-1 pb-1.5 text-xs font-semibold">{title}</div>
        <div className="relative px-1 pb-1.5">
          <Search className="pointer-events-none absolute top-2 left-3 size-3.5 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Search all cards by name"
            className="h-8 pl-7 text-xs"
          />
        </div>
        {query.trim().length < 2 && suggestions.length ? (
          <div className="px-1.5 pb-1 text-[11px] text-muted-foreground">Closest matches from the image</div>
        ) : null}
        <div className="max-h-72 space-y-0.5 overflow-y-auto">
          {search.isFetching && query.trim().length >= 2 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Searching…
            </div>
          ) : !results.length ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {query.trim().length >= 2 ? "No cards found." : "Type at least two letters to search."}
            </p>
          ) : (
            results.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => choose(card)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition hover:bg-muted",
                  currentId === card.id && "bg-primary/10",
                )}
              >
                <CardThumb src={card.imageSmall} className="h-10 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{card.name}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {card.setName ? `${card.setName} · ` : ""}
                    {card.setCode} {card.number}
                  </span>
                </span>
                {currentId === card.id ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function evidenceText(item: ReviewItem, recognized: RecognizedCard | null) {
  if (!recognized) return item.card?.setName ?? "Added by you";
  const parts: string[] = [];
  if (recognized.quantityProblem) parts.push(recognized.quantityProblem);
  if (item.card && recognized.match && item.card.id !== recognized.match.cardId) {
    parts.push("Changed by you.");
  } else {
    parts.push(...recognized.evidence.reasons);
  }
  if (recognized.imageSimilarity !== null && item.card?.id === recognized.match?.cardId) {
    parts.push(`Artwork similarity ${Math.round(recognized.imageSimilarity * 100)}%.`);
  }
  return parts.join(" ");
}

export function CardMatchReview({
  item,
  recognized,
  suggestions,
  imageSrc,
  imageWidth,
  imageHeight,
  issues,
  active,
  onSelect,
  onChange,
  onRemove,
}: {
  item: ReviewItem;
  recognized: RecognizedCard | null;
  suggestions: ImportCardPreview[];
  imageSrc: string | null;
  imageWidth: number;
  imageHeight: number;
  issues: string[];
  active: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<ReviewItem>) => void;
  onRemove: () => void;
}) {
  const status = STATUS[item.status];
  const needsAttention = !item.card || item.quantity === null || (!item.reviewed && item.status !== "matched");
  const setQuantity = (quantity: number) => onChange({ quantity: Math.max(1, Math.min(60, quantity)), reviewed: true });

  return (
    <li
      id={`image-review-${item.key}`}
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-2 px-2.5 py-2 transition sm:flex-row sm:items-center",
        needsAttention && "bg-amber-50/50 dark:bg-amber-500/10",
        active && "bg-primary/5 ring-1 ring-primary/30 ring-inset",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {recognized && imageSrc ? (
          <PosterCrop src={imageSrc} box={recognized.cell.sourceBox} imageWidth={imageWidth} imageHeight={imageHeight} />
        ) : null}
        <CardThumb src={item.card?.imageSmall}>
          <span className="flex h-full items-center justify-center text-amber-600">
            <AlertTriangle className="size-4" />
          </span>
        </CardThumb>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium">{item.card?.name ?? "Choose the card"}</span>
            <span className={cn("shrink-0 rounded px-1.5 py-px text-[10px] font-semibold", status.className)}>
              {item.reviewed && item.status !== "manual" ? "Reviewed" : status.label}
            </span>
          </div>
          <p className="line-clamp-2 text-[11px] text-muted-foreground">{evidenceText(item, recognized)}</p>
          {issues.map((issue) => (
            <p key={issue} className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
              {issue}
            </p>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-auto" onClick={(e) => e.stopPropagation()}>
        {item.card ? <PrintingPicker entry={{ card: item.card, name: item.card.name }} onChoose={(card) => onChange({ card, reviewed: true })} /> : null}
        <CardSearchPicker
          title={item.card ? "Replace card" : "Choose the card"}
          suggestions={suggestions}
          currentId={item.card?.id}
          onChoose={(card) => onChange({ card, reviewed: true })}
          trigger={
            <Button size="icon-sm" variant={item.card ? "ghost" : "outline"} aria-label="Replace card" title="Replace card">
              <Replace className="size-3.5" />
            </Button>
          }
        />
        <span
          className={cn(
            "flex items-center gap-0.5 rounded-md",
            item.quantity === null && "bg-amber-100 ring-1 ring-amber-300 dark:bg-amber-500/15 dark:ring-amber-500/40",
          )}
        >
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Fewer copies"
            disabled={item.quantity === null || item.quantity <= 1}
            onClick={() => item.quantity !== null && setQuantity(item.quantity - 1)}
          >
            <Minus className="size-3" />
          </Button>
          <input
            aria-label="Quantity"
            inputMode="numeric"
            value={item.quantity ?? ""}
            placeholder="?"
            onChange={(e) => {
              const n = Number.parseInt(e.target.value, 10);
              onChange({ quantity: Number.isFinite(n) && n > 0 ? Math.min(n, 60) : null, reviewed: true });
            }}
            className="w-7 bg-transparent text-center text-sm font-semibold tabular-nums outline-none placeholder:text-amber-700 dark:placeholder:text-amber-400"
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="More copies"
            disabled={item.quantity !== null && item.quantity >= 60}
            onClick={() => setQuantity((item.quantity ?? 0) + 1)}
          >
            <Plus className="size-3" />
          </Button>
        </span>
        {!item.reviewed && item.card && item.quantity !== null && item.status !== "manual" ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Mark as reviewed"
            title="Looks right"
            onClick={() => onChange({ reviewed: true })}
          >
            <Check className="size-3.5" />
          </Button>
        ) : null}
        <Button size="icon-sm" variant="ghost" aria-label="Remove card" title="Remove card" onClick={onRemove}>
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </li>
  );
}
