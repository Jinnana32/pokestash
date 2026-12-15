"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Check, Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCollection } from "@/hooks/use-collection";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";

/** Pick a binder cover from owned card art, or paste an image URL. */
export function CoverPickerDialog({
  open,
  onOpenChange,
  value,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string | null;
  onSelect: (url: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [customUrl, setCustomUrl] = useState("");
  const { data: items, isLoading } = useCollection({ q: debouncedQ });

  const cards = useMemo(() => {
    const seen = new Set<string>();
    return (items ?? [])
      .map((item) => item.cards)
      .filter((card) => {
        if (!card?.image_large && !card?.image_small) return false;
        if (seen.has(card.id)) return false;
        seen.add(card.id);
        return true;
      });
  }, [items]);

  function choose(url: string | null) {
    onSelect(url);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Change cover</DialogTitle>
          <DialogDescription>
            Use art from a card you own, or paste an image URL.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search your collection…"
            value={q}
            onValueChange={setQ}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-muted/20 p-3">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading collection…
            </div>
          ) : cards.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No owned cards match. Add cards to your collection first, or
              paste an image URL below.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {cards.map((card) => {
                const url = card.image_large ?? card.image_small;
                const active = url === value;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => choose(url)}
                    className={cn(
                      "relative aspect-[245/342] overflow-hidden rounded-md border bg-background transition hover:border-primary/60",
                      active && "border-primary ring-2 ring-primary/40",
                    )}
                  >
                    <Image
                      src={card.image_small ?? url!}
                      alt={card.name}
                      fill
                      sizes="120px"
                      className="object-cover"
                      unoptimized
                    />
                    {active ? (
                      <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <Input
            placeholder="https://…"
            value={customUrl}
            onValueChange={setCustomUrl}
          />
          <Button
            variant="outline"
            disabled={!/^https:\/\//.test(customUrl.trim())}
            onClick={() => choose(customUrl.trim())}
          >
            Use URL
          </Button>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            disabled={!value}
            onClick={() => choose(null)}
          >
            Remove cover
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
