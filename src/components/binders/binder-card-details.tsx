"use client";

import Image from "next/image";
import { ImageIcon, Trash2, User, X } from "lucide-react";

import { AvailabilityBadge } from "@/components/binders/binder-bits";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CardWithSet, SlotAvailability } from "@/lib/types/database";

const AVAILABILITY_LABELS: Record<SlotAvailability, string> = {
  showcase: "Showcase only",
  trade: "Available for trade",
  sale: "Available for sale",
};

export function BinderCardDetails({
  card,
  availability,
  ownerName,
  ownedQty,
  onClose,
  onAvailabilityChange,
  onRemove,
  onSetCover,
}: {
  card: CardWithSet;
  availability: SlotAvailability;
  ownerName?: string | null;
  ownedQty?: number;
  onClose: () => void;
  onAvailabilityChange?: (value: SlotAvailability) => void;
  onRemove?: () => void;
  onSetCover?: () => void;
}) {
  const editable = Boolean(onAvailabilityChange);
  const details: [string, React.ReactNode][] = [
    ["Set", card.sets?.name ?? card.set_id],
    ["Card number", `#${card.number}`],
    ["Rarity", card.rarity ?? "—"],
    ["Type", card.supertype + (card.types?.length ? ` · ${card.types.join(", ")}` : "")],
  ];
  if (card.hp) details.push(["HP", card.hp]);
  if (card.artist) details.push(["Illustrator", card.artist]);
  if (typeof ownedQty === "number") details.push(["Copies owned", ownedQty]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2.5">
        <h2 className="text-sm font-semibold">Card details</h2>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close details">
          <X />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="mx-auto w-full max-w-[220px]">
          <div className="relative aspect-[245/342] overflow-hidden rounded-lg shadow-lg ring-1 ring-black/5">
            {card.image_large || card.image_small ? (
              <Image
                src={(card.image_large ?? card.image_small)!}
                alt={card.name}
                fill
                sizes="220px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-muted text-sm">{card.name}</div>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-lg font-semibold leading-tight">{card.name}</h3>
          <p className="text-sm text-muted-foreground">
            {card.supertype}
            {card.rarity ? ` · ${card.rarity}` : ""}
          </p>
          {!editable ? <AvailabilityBadge availability={availability} className="mt-2" /> : null}
        </div>

        {editable ? (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Listing
            </div>
            <Select
              value={availability}
              onValueChange={(v) => {
                if (v) onAvailabilityChange?.(v as SlotAvailability);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{(v: SlotAvailability) => AVAILABILITY_LABELS[v]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Object.entries(AVAILABILITY_LABELS).map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Trade and sale listings are shown as badges for now.
            </p>
          </div>
        ) : null}

        <dl className="divide-y rounded-lg border text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
          {ownerName ? (
            <div className="flex justify-between gap-3 px-3 py-2">
              <dt className="text-muted-foreground">Owner</dt>
              <dd className="inline-flex items-center gap-1 font-medium">
                <User className="size-3.5 text-muted-foreground" />
                {ownerName}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {onRemove || onSetCover ? (
        <div className="flex gap-2 border-t p-3">
          {onSetCover ? (
            <Button variant="outline" className="flex-1" onClick={onSetCover}>
              <ImageIcon />
              Set as cover
            </Button>
          ) : null}
          {onRemove ? (
            <Button variant="destructive" className="flex-1" onClick={onRemove}>
              <Trash2 />
              Remove
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
