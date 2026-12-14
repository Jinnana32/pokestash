"use client";

import Image from "next/image";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CardWithSet } from "@/lib/types/database";

type CardTileProps = {
  card: CardWithSet;
  ownedQty?: number;
  neededQty?: number;
  greyed?: boolean;
  selected?: boolean;
  footer?: React.ReactNode;
  onClick?: () => void;
  className?: string;
};

export function CardTile({
  card,
  ownedQty,
  neededQty,
  greyed,
  selected,
  footer,
  onClick,
  className,
}: CardTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex flex-col overflow-hidden rounded-lg border bg-card text-left transition",
        selected ? "border-primary ring-2 ring-primary/30" : "border-border/80",
        greyed ? "opacity-45 grayscale" : "hover:border-primary/50",
        onClick ? "cursor-pointer" : "cursor-default",
        className,
      )}
    >
      <div className="relative aspect-[245/342] bg-muted/40">
        {card.image_small ? (
          <Image
            src={card.image_small}
            alt={card.name}
            fill
            sizes="(max-width: 768px) 33vw, 160px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
            {card.name}
          </div>
        )}
        {typeof ownedQty === "number" ? (
          <span className="absolute left-1.5 top-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold shadow-sm">
            ×{ownedQty}
          </span>
        ) : null}
        {typeof neededQty === "number" && neededQty > 0 ? (
          <span className="absolute right-1.5 top-1.5 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
            need {neededQty}
          </span>
        ) : null}
      </div>
      <div className="space-y-1 p-2">
        <div className="line-clamp-1 text-xs font-medium leading-tight">
          {card.name}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
          <span>
            {card.sets?.ptcgo_code || card.set_id} {card.number}
          </span>
          {card.rarity ? (
            <Badge variant="secondary" className="h-4 px-1 text-[9px]">
              {card.rarity}
            </Badge>
          ) : null}
        </div>
        {footer}
      </div>
    </button>
  );
}
