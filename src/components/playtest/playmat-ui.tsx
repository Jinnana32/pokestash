"use client";

import type { MouseEvent, ReactNode } from "react";
import Image from "next/image";
import { Layers, Trash2 } from "lucide-react";
import { useDraggable, useDroppable } from "@dnd-kit/core";

import { EnergyIcon } from "@/components/cards/energy-icon";
import { isEnergy, isTool } from "@/lib/playtest/engine";
import type { PlayCard } from "@/lib/playtest/types";
import { cn } from "@/lib/utils";

export function NightJokerBrand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative size-11 overflow-hidden rounded-md">
        <Image
          src="/nightjoker/emblem.jpg"
          alt=""
          fill
          sizes="44px"
          className="object-cover mix-blend-lighten"
        />
      </span>
      <div className="leading-none">
        <p className="text-[26px] font-black tracking-tight text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
          Night<span className="text-[#FF275E]">Joker</span>
        </p>
        <p className="mt-1 text-[9px] font-semibold tracking-[0.32em] text-[#D9E1F0]">TCG SIMULATOR</p>
      </div>
    </div>
  );
}

export function PokeballMark({ className }: { className?: string }) {
  return (
    <span className={cn("relative size-9 rounded-full border-[1.5px] border-white/75", className)}>
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/75" />
      <span className="absolute top-1/2 left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-[#0B1220]" />
    </span>
  );
}

export function CardBack({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "pointer-events-none relative block aspect-[245/342] overflow-hidden rounded-[7px] shadow-[0_8px_18px_rgba(0,0,0,0.45)] ring-1 ring-[#FF275E]/35",
        className,
      )}
    >
      <Image src="/nightjoker/card-back.jpg" alt="" fill sizes="160px" className="pointer-events-none object-cover" />
    </span>
  );
}

export function CardFace({ card, className }: { card: PlayCard; className?: string }) {
  const image = card.card.image_large ?? card.card.image_small;
  if (card.faceDown) return <CardBack className={className} />;
  if (image) {
    return (
      <span
        className={cn(
          "pointer-events-none relative block aspect-[245/342] overflow-hidden rounded-[7px] bg-[#111827] shadow-[0_8px_18px_rgba(0,0,0,0.45)] ring-1 ring-white/15",
          className,
        )}
      >
        <Image src={image} alt={card.card.name} fill sizes="220px" className="pointer-events-none object-contain" unoptimized />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "pointer-events-none flex aspect-[245/342] items-center justify-center rounded-[7px] border border-white/20 bg-[#111827] p-1 text-center text-[10px] text-white",
        className,
      )}
    >
      {card.card.name}
    </span>
  );
}

function AttachmentTray({ card }: { card: PlayCard }) {
  if (!card.attached.length && !card.evolution.length) return null;
  return (
    <span className="pointer-events-none absolute inset-x-0 -bottom-2 flex items-end justify-center gap-0.5">
      {card.evolution.length ? (
        <span className="rounded bg-black/80 px-1 text-[8px] font-semibold text-white">
          e{card.evolution.length}
        </span>
      ) : null}
      {card.attached.map((attached) => {
        const type = attached.card.types?.[0];
        if (isEnergy(attached.card) && type) {
          return <EnergyIcon key={attached.instanceId} type={type} className="drop-shadow" />;
        }
        const image = attached.card.image_small ?? attached.card.image_large;
        return image ? (
          <span
            key={attached.instanceId}
            className={cn(
              "relative h-5 w-3.5 overflow-hidden rounded-[2px] ring-1",
              isTool(attached.card) ? "ring-[#00DDF5]/80" : "ring-white/40",
            )}
          >
            <Image src={image} alt={attached.card.name} fill sizes="20px" className="pointer-events-none object-contain" unoptimized />
          </span>
        ) : (
          <span key={attached.instanceId} className="rounded bg-black/80 px-1 text-[8px] text-white">
            {attached.card.name.slice(0, 3)}
          </span>
        );
      })}
    </span>
  );
}

export function PlayCardView({
  card,
  selected,
  onSelect,
  onMenu,
  onDoubleClick,
  className,
  droppable,
  hoverGrow,
  hideAttachments,
}: {
  card: PlayCard;
  selected: boolean;
  onSelect: () => void;
  onMenu: (event: MouseEvent) => void;
  onDoubleClick?: (event: MouseEvent) => void;
  className?: string;
  droppable?: boolean;
  hoverGrow?: boolean;
  hideAttachments?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.instanceId,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `card:${card.instanceId}`,
    disabled: !droppable,
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <button
      ref={(node) => {
        setNodeRef(node);
        if (droppable) setDropRef(node);
      }}
      type="button"
      style={style}
      className={cn(
        "relative shrink-0 touch-none transition-transform",
        hoverGrow && "hover:z-10 hover:-translate-y-2 hover:scale-110",
        isDragging && "opacity-40",
        selected && "rounded-[8px] ring-2 ring-[#FF275E]",
        isOver && "rounded-[8px] ring-2 ring-[#00E5FF]",
        className,
      )}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onDoubleClick={
        onDoubleClick
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              onDoubleClick(event);
            }
          : undefined
      }
      onContextMenu={onMenu}
      {...listeners}
      {...attributes}
    >
      <CardFace card={card} />
      {card.damage > 0 ? (
        <span className="absolute -top-1 -left-1 rounded bg-[#FF275E] px-1 text-[10px] font-bold text-white shadow">
          {card.damage}
        </span>
      ) : null}
      {card.marker ? (
        <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-300 ring-1 ring-white" />
      ) : null}
      {hideAttachments ? null : <AttachmentTray card={card} />}
    </button>
  );
}

export function ZoneSlot({
  id,
  label,
  accent = "plain",
  brackets,
  className,
  children,
  onMenu,
  onClick,
}: {
  id: string;
  label?: string;
  hint?: string;
  accent?: "magenta" | "cyan" | "plain";
  brackets?: boolean;
  className?: string;
  children?: ReactNode;
  onMenu?: (event: MouseEvent) => void;
  onClick?: (event: MouseEvent) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "relative flex flex-col items-center justify-center rounded-[14px] border bg-[#080D18]/38 p-0",
        accent === "magenta" && "border-[#FF275E] shadow-[0_0_18px_rgba(255,39,94,0.38)]",
        accent === "cyan" && "border-[#00E5FF]/80 shadow-[0_0_14px_rgba(0,229,255,0.18)]",
        accent === "plain" && "border-white/70",
        isOver && "ring-2 ring-[#00E5FF]",
        className,
      )}
      onContextMenu={onMenu}
      onClick={onClick ? (event) => onClick(event) : undefined}
    >
      {brackets ? (
        <>
          <span className="pointer-events-none absolute top-1.5 left-1.5 h-3.5 w-3.5 border-t border-l border-white/85" />
          <span className="pointer-events-none absolute top-1.5 right-1.5 h-3.5 w-3.5 border-t border-r border-white/85" />
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3.5 w-3.5 border-b border-l border-white/85" />
          <span className="pointer-events-none absolute right-1.5 bottom-1.5 h-3.5 w-3.5 border-r border-b border-white/85" />
        </>
      ) : null}
      {children}
      {label ? (
        <p className="mt-1.5 text-center text-[10px] font-semibold tracking-[0.18em] text-white uppercase">
          {label}
        </p>
      ) : null}
    </div>
  );
}

export function EmptySlotMark({
  label,
  icon,
}: {
  label?: string;
  icon?: "pokeball" | "stadium" | "deck" | "discard";
}) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-2 px-2 text-white">
      {icon === "deck" ? (
        <Layers className="size-8 text-white/90" />
      ) : icon === "discard" ? (
        <Trash2 className="size-8 text-white/90" />
      ) : icon === "stadium" ? (
        <span className="relative h-7 w-10 rounded-sm border border-white/80">
          <span className="absolute inset-x-1 top-1/2 h-px bg-white/70" />
        </span>
      ) : (
        <PokeballMark />
      )}
      {label ? (
        <span className="px-1 text-center text-[10px] font-semibold tracking-[0.16em] uppercase">{label}</span>
      ) : null}
    </div>
  );
}
