import Image from "next/image";
import { Plus } from "lucide-react";

import { BINDER_LAYOUTS } from "@/lib/binders/draft";
import type { BinderLayout, CardWithSet } from "@/lib/types/database";
import { cn } from "@/lib/utils";

/** Clear-plastic page with ring holes; children are the pockets. */
export function BinderPageFrame({
  layout,
  children,
  className,
  rings = true,
}: {
  layout: BinderLayout;
  children: React.ReactNode;
  className?: string;
  rings?: boolean;
}) {
  const { cols } = BINDER_LAYOUTS[layout] ?? BINDER_LAYOUTS["3x3"];
  return (
    <div
      className={cn(
        "relative rounded-xl border border-white/70 bg-[linear-gradient(160deg,oklch(0.95_0.005_220),oklch(0.9_0.008_220))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_30px_-12px_rgba(15,40,60,0.35)] sm:p-4",
        rings && "pl-7 sm:pl-9",
        className,
      )}
    >
      {rings ? (
        <div className="pointer-events-none absolute inset-y-0 left-1.5 flex flex-col justify-around py-10 sm:left-2.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="block size-3 rounded-full bg-[oklch(0.82_0.01_220)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] sm:size-3.5"
            />
          ))}
        </div>
      ) : null}
      <div
        className="grid gap-2 sm:gap-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {children}
      </div>
    </div>
  );
}

/** One sleeve pocket: card art behind a glossy sleeve, or an empty pocket. */
export function SleevePocket({
  card,
  selected,
  highlighted,
  dimmed,
  emptyLabel = "Add Card",
  showEmptyAction = true,
  className,
  children,
}: {
  card: CardWithSet | null | undefined;
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  emptyLabel?: string;
  showEmptyAction?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative aspect-[245/342] w-full rounded-[7px] transition-[box-shadow,transform] duration-150",
        card
          ? "bg-white/60 p-[3px] shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_0_0_1px_rgba(255,255,255,0.9)]"
          : "border border-dashed border-[oklch(0.78_0.015_220)] bg-white/45 shadow-[inset_0_1px_3px_rgba(15,40,60,0.08)]",
        selected && "ring-2 ring-primary ring-offset-2 ring-offset-[oklch(0.93_0.006_220)]",
        highlighted && "ring-2 ring-primary/60 ring-offset-1",
        className,
      )}
    >
      {card ? (
        <div className={cn("relative h-full w-full overflow-hidden rounded-[5px]", dimmed && "opacity-40")}>
          {card.image_small ? (
            <Image
              src={card.image_small}
              alt={card.name}
              fill
              sizes="(max-width: 768px) 30vw, 200px"
              className="object-cover"
              unoptimized
              draggable={false}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-muted p-2 text-center text-xs text-muted-foreground">
              {card.name}
            </div>
          )}
          {/* sleeve sheen */}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0)_38%,rgba(255,255,255,0)_70%,rgba(255,255,255,0.12)_100%)]" />
        </div>
      ) : showEmptyAction ? (
        <div className="flex h-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
          <span className="flex size-7 items-center justify-center rounded-full bg-[oklch(0.75_0.015_220)] text-white sm:size-8">
            <Plus className="size-4" />
          </span>
          <span className="text-[10px] font-medium sm:text-xs">{emptyLabel}</span>
        </div>
      ) : null}
      {children}
    </div>
  );
}
