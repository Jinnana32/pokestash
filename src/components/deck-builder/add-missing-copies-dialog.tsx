"use client";

import { useEffect, useState } from "react";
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
import type { CollectionLocation } from "@/lib/types/database";

export function AddMissingCopiesDialog({
  open,
  onOpenChange,
  cardCount,
  copyCount,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardCount: number;
  copyCount: number;
  pending?: boolean;
  onConfirm: (location: CollectionLocation) => void;
}) {
  const [location, setLocation] = useState<CollectionLocation>("binder");

  useEffect(() => {
    if (open) setLocation(readSavedLocation());
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="z-[70] max-w-[calc(100%-1.5rem)] sm:max-w-md"
        overlayClassName="z-[70]"
      >
        <DialogHeader>
          <DialogTitle>Add missing copies</DialogTitle>
          <DialogDescription>
            {copyCount === 0
              ? "You already own every card in this list."
              : `Add ${copyCount} ${copyCount === 1 ? "copy" : "copies"} across ${cardCount} ${cardCount === 1 ? "card" : "cards"} you don’t own yet.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <p className="text-sm font-medium">Put them in</p>
          <LocationToggle value={location} onChange={setLocation} />
        </div>

        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={pending || copyCount === 0}
            onClick={() => onConfirm(location)}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Add {copyCount} {copyCount === 1 ? "copy" : "copies"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
