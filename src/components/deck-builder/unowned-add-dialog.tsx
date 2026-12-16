"use client";

import { useState } from "react";
import Image from "next/image";
import { Loader2 } from "lucide-react";

import {
  LocationToggle,
  readSavedLocation,
} from "@/components/deck-builder/add-to-collection-popover";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CardWithSet, CollectionLocation } from "@/lib/types/database";

export function UnownedAddDialog({
  card,
  owned,
  pending,
  onOpenChange,
  onListOnly,
  onAddToCollection,
}: {
  card: CardWithSet | null;
  owned: number;
  pending?: boolean;
  onOpenChange: (open: boolean) => void;
  onListOnly: () => void;
  onAddToCollection: (location: CollectionLocation) => void;
}) {
  const [location, setLocation] = useState<CollectionLocation>(() =>
    typeof window === "undefined" ? "binder" : readSavedLocation(),
  );

  return (
    <Dialog
      open={!!card}
      onOpenChange={(open) => {
        if (!open && pending) return;
        onOpenChange(open);
      }}
    >
      <DialogContent
        className="z-[70] max-w-[calc(100%-1.5rem)] sm:max-w-md"
        overlayClassName="z-[70]"
      >
        <DialogHeader>
          <DialogTitle>
            {owned === 0 ? "You don't own this card" : "Not enough copies"}
          </DialogTitle>
          <DialogDescription>
            {card
              ? owned === 0
                ? `${card.name} isn’t in your collection yet. Add a copy there, or only put it on the deck list.`
                : `You own ${owned} ${owned === 1 ? "copy" : "copies"} of ${card.name}. Add another to your collection, or only put it on the deck list.`
              : "Choose how to add this card."}
          </DialogDescription>
        </DialogHeader>

        {card ? (
          <div className="flex items-center gap-3">
            <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
              {card.image_small ? (
                <Image
                  src={card.image_small}
                  alt=""
                  fill
                  sizes="48px"
                  className="object-cover"
                  unoptimized
                />
              ) : null}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium">{card.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {card.sets?.name ?? card.set_id} · #{card.number}
              </p>
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <p className="text-sm font-medium">Collection location</p>
          <LocationToggle value={location} onChange={setLocation} />
        </div>

        <DialogFooter className="gap-2 sm:justify-end">
          <Button variant="outline" disabled={pending} onClick={onListOnly}>
            List only
          </Button>
          <Button disabled={pending} onClick={() => onAddToCollection(location)}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Add to collection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
