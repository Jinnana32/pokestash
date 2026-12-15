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
import type { CardWithSet } from "@/lib/types/database";
import { cn } from "@/lib/utils";

type CoverPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string | null;
  onSelect: (url: string | null) => void;
  /** Cards to choose from. Defaults to the user's collection. */
  cards?: CardWithSet[];
  description?: string;
};

/** Pick a cover from card art, or paste an image URL. */
export function CoverPickerDialog(props: CoverPickerProps) {
  if (props.cards) return <CoverPicker {...props} cards={props.cards} loading={false} />;
  return <CollectionCoverPicker {...props} />;
}

function CollectionCoverPicker(props: CoverPickerProps) {
  const { data: items, isLoading } = useCollection();
  const cards = useMemo(() => (items ?? []).map((item) => item.cards), [items]);
  return (
    <CoverPicker
      {...props}
      cards={cards}
      loading={isLoading}
      description={props.description ?? "Use art from a card you own, or paste an image URL."}
    />
  );
}

function CoverPicker({
  open,
  onOpenChange,
  value,
  onSelect,
  cards: source,
  loading,
  description = "Use card art, or paste an image URL.",
}: CoverPickerProps & { cards: (CardWithSet | null)[]; loading: boolean }) {
  const [q, setQ] = useState("");
  const [customUrl, setCustomUrl] = useState("");

  const cards = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const seen = new Set<string>();
    return source.filter((card): card is CardWithSet => {
      if (!card?.image_large && !card?.image_small) return false;
      if (seen.has(card.id)) return false;
      seen.add(card.id);
      return !needle || card.name.toLowerCase().includes(needle);
    });
  }, [source, q]);

  function choose(url: string | null) {
    onSelect(url);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Change cover</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search cards…" value={q} onValueChange={setQ} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-muted/20 p-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading cards…
            </div>
          ) : cards.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No cards match. You can paste an image URL below.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {cards.map((card) => {
                const url = (card.image_large ?? card.image_small)!;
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
                      src={card.image_small ?? url}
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
          <Input placeholder="https://…" value={customUrl} onValueChange={setCustomUrl} />
          <Button
            variant="outline"
            disabled={!/^https:\/\//.test(customUrl.trim())}
            onClick={() => choose(customUrl.trim())}
          >
            Use URL
          </Button>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" disabled={!value} onClick={() => choose(null)}>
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
