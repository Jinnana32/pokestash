"use client";

import { useState, type ReactElement } from "react";
import { Loader2, Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAddToCollection } from "@/hooks/use-collection";
import type { CardWithSet, CollectionLocation } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const LOCATION_KEY = "pokestash:add-location";
export const LOCATIONS: { value: CollectionLocation; label: string }[] = [
  { value: "binder", label: "Binder" },
  { value: "stash", label: "Stash" },
  { value: "bulk", label: "Bulk" },
];

export function readSavedLocation(): CollectionLocation {
  try {
    const saved = window.localStorage.getItem(LOCATION_KEY);
    return LOCATIONS.some((l) => l.value === saved) ? (saved as CollectionLocation) : "binder";
  } catch {
    return "binder";
  }
}

export function saveLocation(value: CollectionLocation) {
  try {
    window.localStorage.setItem(LOCATION_KEY, value);
  } catch {
    /* storage unavailable */
  }
}

export function LocationToggle({
  value,
  onChange,
  className,
}: {
  value: CollectionLocation;
  onChange: (value: CollectionLocation) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-3 rounded-lg bg-muted p-0.5", className)}>
      {LOCATIONS.map((l) => (
        <button
          key={l.value}
          type="button"
          onClick={() => {
            onChange(l.value);
            saveLocation(l.value);
          }}
          aria-pressed={value === l.value}
          className={cn(
            "rounded-md px-2 py-1 text-xs font-medium transition",
            value === l.value
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

/** One pip per copy the deck runs: owned (solid), being added (outlined), missing (dashed). */
export function CopyPips({
  total,
  owned,
  adding = 0,
  size = "sm",
  className,
}: {
  total: number;
  owned: number;
  adding?: number;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={cn("flex flex-wrap items-center justify-center gap-0.5", className)}
      aria-label={`Own ${Math.min(owned, total)} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => {
        const state = i < owned ? "owned" : i < owned + adding ? "adding" : "missing";
        return (
          <span
            key={i}
            className={cn(
              "rounded-full transition-colors",
              size === "md" ? "size-3" : "size-2",
              state === "owned" && "bg-primary",
              state === "adding" && "bg-primary/30 ring-[1.5px] ring-primary ring-inset",
              state === "missing" && "border border-dashed border-muted-foreground/60 bg-background/80",
            )}
          />
        );
      })}
    </span>
  );
}

export function AddToCollectionPopover({
  card,
  deckQty,
  owned,
  trigger,
  onOpenChange,
}: {
  card: CardWithSet;
  deckQty: number;
  owned: number;
  trigger: ReactElement;
  onOpenChange?: (open: boolean) => void;
}) {
  const missing = Math.max(1, deckQty - owned);
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(1);
  const [location, setLocation] = useState<CollectionLocation>("binder");
  const add = useAddToCollection();

  function handleOpenChange(next: boolean) {
    if (next) {
      setQty(1);
      setLocation(readSavedLocation());
    }
    setOpen(next);
    onOpenChange?.(next);
  }

  function submit() {
    add.mutate(
      { cardId: card.id, quantity: qty, location },
      { onSuccess: () => handleOpenChange(false) },
    );
  }

  const clamped = Math.min(qty, missing);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger render={trigger} />
      <PopoverContent side="top" className="w-64 space-y-3">
        <div>
          <PopoverTitle className="truncate">{card.name}</PopoverTitle>
          <PopoverDescription>
            Deck runs {deckQty} · You own {owned}
          </PopoverDescription>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-2.5 py-2">
          <CopyPips total={deckQty} owned={owned} adding={clamped} size="md" className="justify-start" />
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
            {owned + clamped}/{deckQty} after
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">Copies to add</span>
          <div className="flex items-center gap-1">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Fewer"
              disabled={clamped <= 1}
              onClick={() => setQty(Math.max(1, clamped - 1))}
            >
              <Minus className="size-3" />
            </Button>
            <span className="w-7 text-center text-sm font-semibold tabular-nums">{clamped}</span>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="More"
              disabled={clamped >= missing}
              onClick={() => setQty(Math.min(missing, clamped + 1))}
            >
              <Plus className="size-3" />
            </Button>
            {missing > 1 ? (
              <button
                type="button"
                onClick={() => setQty(missing)}
                className={cn(
                  "ml-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition",
                  clamped === missing
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                All ({missing})
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-xs font-medium">Put in</span>
          <LocationToggle value={location} onChange={setLocation} />
        </div>

        <Button className="w-full" onClick={submit} disabled={add.isPending}>
          {add.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Add {clamped} {clamped === 1 ? "copy" : "copies"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
