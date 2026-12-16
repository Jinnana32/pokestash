"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useDroppable } from "@dnd-kit/core";
import { ChevronUp } from "lucide-react";

import { EnergyIcon } from "@/components/cards/energy-icon";
import { CardFace, PlayCardView, useLongPress } from "@/components/playtest/playmat-ui-mobile";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ATTACHMENT_COLORS,
  hasPlayAttachments,
  splitPlayAttachments,
} from "@/lib/playtest/attachments";
import { isEnergy, isTool } from "@/lib/playtest/engine";
import type { PlayCard } from "@/lib/playtest/types";
import { cn } from "@/lib/utils";

type Density = "active" | "bench";

function useAttachPulse(count: number) {
  const previous = useRef(count);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (count > previous.current) {
      setPulse(true);
      const timer = window.setTimeout(() => setPulse(false), 280);
      previous.current = count;
      return () => window.clearTimeout(timer);
    }
    previous.current = count;
  }, [count]);

  return pulse;
}

export function EvolutionStack({
  evolution,
  density,
  selectedId,
  onOpenHistory,
  onInspect,
  onMenu,
}: {
  evolution: PlayCard[];
  density: Density;
  selectedId: string | null;
  onOpenHistory: () => void;
  onInspect: (card: PlayCard) => void;
  onMenu: (event: MouseEvent, card: PlayCard) => void;
}) {
  if (!evolution.length) return null;
  const stepX = density === "bench" ? 3 : 5;
  const stepY = density === "bench" ? 4 : 6;

  return (
    <>
      {evolution.map((card, index) => {
        const depth = evolution.length - index;
        return (
          <EvolutionPeek
            key={card.instanceId}
            card={card}
            depth={depth}
            stepX={stepX}
            stepY={stepY}
            index={index}
            selected={selectedId === card.instanceId}
            onOpenHistory={onOpenHistory}
            onInspect={onInspect}
            onMenu={onMenu}
          />
        );
      })}
    </>
  );
}

function EvolutionPeek({
  card,
  depth,
  stepX,
  stepY,
  index,
  selected,
  onOpenHistory,
  onInspect,
  onMenu,
}: {
  card: PlayCard;
  depth: number;
  stepX: number;
  stepY: number;
  index: number;
  selected: boolean;
  onOpenHistory: () => void;
  onInspect: (card: PlayCard) => void;
  onMenu: (event: MouseEvent, card: PlayCard) => void;
}) {
  const longPress = useLongPress((event) => onMenu(event, card));
  return (
    <button
      type="button"
      title={card.card.name}
      className={cn(
        "absolute rounded-[7px] text-left transition-transform duration-200 motion-reduce:transition-none",
        selected && "ring-2 ring-[#FF2B87]",
      )}
      style={{
        width: "100%",
        left: `-${depth * stepX}px`,
        top: `-${depth * stepY}px`,
        zIndex: index + 1,
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (longPress.consumeClick()) return;
        onOpenHistory();
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onInspect(card);
      }}
      onContextMenu={(event) => onMenu(event, card)}
      onPointerDown={(event) => {
        event.stopPropagation();
        longPress.onPointerDown(event);
      }}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerCancel={longPress.onPointerCancel}
    >
      <CardFace
        card={card}
        className="shadow-[0_0_10px_rgba(255,43,135,0.28)] ring-1 ring-[#FF2B87]/70"
      />
    </button>
  );
}

export function ToolAttachmentCard({
  card,
  density,
  selected,
  tool = true,
  onInspect,
  onMenu,
}: {
  card: PlayCard;
  density: Density;
  selected: boolean;
  tool?: boolean;
  onInspect: () => void;
  onMenu: (event: MouseEvent) => void;
}) {
  const longPress = useLongPress(onMenu);
  return (
    <button
      type="button"
      title={card.card.name}
      className={cn(
        "relative block overflow-hidden rounded-[4px] bg-[#111827] shadow-[0_6px_12px_rgba(0,0,0,0.4)] ring-1 transition-transform duration-200 motion-reduce:transition-none",
        tool === false ? "ring-white/45" : "ring-[#00DDF5]",
        density === "bench" ? "w-[18px]" : "w-[28px]",
        selected && (tool === false ? "ring-2 ring-white/70" : "ring-2 ring-[#00DDF5]"),
      )}
      onClick={(event) => {
        event.stopPropagation();
        if (longPress.consumeClick()) return;
        onInspect();
      }}
      onContextMenu={(event) => onMenu(event)}
      onPointerDown={(event) => {
        event.stopPropagation();
        longPress.onPointerDown(event);
      }}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerCancel={longPress.onPointerCancel}
    >
      <CardFace card={card} className="w-full rounded-[4px] shadow-none ring-0" />
    </button>
  );
}

export function ToolAttachmentGroup({
  tools,
  density,
  selectedId,
  pulse,
  onInspect,
  onMenu,
}: {
  tools: PlayCard[];
  density: Density;
  selectedId: string | null;
  pulse: boolean;
  onInspect: (card: PlayCard) => void;
  onMenu: (event: MouseEvent, card: PlayCard) => void;
}) {
  if (!tools.length) return null;
  return (
    <div
      className={cn(
        "absolute top-[22%] z-30 flex items-center",
        density === "bench" ? "left-[86%]" : "left-[98%]",
        pulse && "nj-attach-tool",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "h-0.5 rounded-full bg-[#00DDF5] shadow-[0_0_8px_rgba(0,221,245,0.8)]",
          density === "bench" ? "w-1.5" : "w-2.5",
        )}
      />
      <span
        aria-hidden
        className="size-1.5 rounded-full bg-[#00DDF5] shadow-[0_0_6px_rgba(0,221,245,0.9)]"
      />
      <div className={cn("flex flex-col", density === "bench" ? "ml-0.5 gap-0.5" : "ml-1 gap-1")}>
        {tools.map((card) => (
          <ToolAttachmentCard
            key={card.instanceId}
            card={card}
            density={density}
            selected={selectedId === card.instanceId}
            tool={isTool(card.card)}
            onInspect={() => onInspect(card)}
            onMenu={(event) => onMenu(event, card)}
          />
        ))}
      </div>
    </div>
  );
}

export function EnergyAttachmentCard({
  card,
  density,
}: {
  card: PlayCard;
  density: Density;
}) {
  const image = card.card.image_small ?? card.card.image_large;
  const type = card.card.types?.[0];
  return (
    <span
      className={cn(
        "relative block overflow-hidden rounded-[4px] bg-[#111827] shadow-[0_4px_10px_rgba(0,0,0,0.45)] ring-1 ring-[#FFB21A]",
        density === "bench" ? "w-4" : "w-[22px]",
      )}
    >
      {image ? (
        <CardFace card={card} className="w-full rounded-[4px] shadow-none ring-0" />
      ) : isEnergy(card.card) && type ? (
        <span className="flex aspect-[245/342] items-center justify-center">
          <EnergyIcon type={type} />
        </span>
      ) : (
        <span className="flex aspect-[245/342] items-center justify-center px-0.5 text-[7px] text-white">
          {card.card.name.slice(0, 3)}
        </span>
      )}
    </span>
  );
}

export function EnergyAttachmentGroup({
  energy,
  density,
  selectedId,
  pulse,
  onOpenViewer,
}: {
  energy: PlayCard[];
  density: Density;
  selectedId: string | null;
  pulse: boolean;
  onOpenViewer: () => void;
}) {
  if (!energy.length) return null;
  const visibleLimit = density === "bench" ? 3 : 4;
  const visible = energy.slice(0, visibleLimit);
  const overflow = energy.length - visible.length;
  const selected = energy.some((card) => card.instanceId === selectedId);

  return (
    <button
      type="button"
      title={`${energy.length} Energy`}
      className={cn(
        "absolute top-[94%] left-1/2 z-30 flex -translate-x-1/2 items-center",
        pulse && "nj-attach-energy",
        selected && "rounded-md ring-2 ring-[#FFB21A]",
      )}
      onClick={(event) => {
        event.stopPropagation();
        onOpenViewer();
      }}
    >
      {visible.map((card, index) => {
        const type = card.card.types?.[0];
        return (
          <span
            key={card.instanceId}
            className="relative"
            style={{ marginLeft: index === 0 ? 0 : -4, zIndex: index + 1 }}
          >
            {isEnergy(card.card) && type ? (
              <EnergyIcon type={type} className={density === "bench" ? "size-4 drop-shadow" : "size-5 drop-shadow"} />
            ) : (
              <EnergyAttachmentCard card={card} density={density} />
            )}
          </span>
        );
      })}
      {overflow > 0 ? (
        <span className="mb-0.5 ml-1 rounded-full bg-[#1A1408] px-1 py-0.5 text-[7px] font-bold tracking-wide text-[#FFB21A] ring-1 ring-[#FFB21A]/80">
          +{overflow}
        </span>
      ) : null}
    </button>
  );
}

export function PokemonCardStack({
  card,
  density,
  cardClassName,
  selected,
  selectedId,
  droppable,
  onSelect,
  onMenu,
  onDoubleClick,
  onInspect,
  onOpenEvolution,
  onOpenEnergy,
}: {
  card: PlayCard;
  density: Density;
  cardClassName?: string;
  selected: boolean;
  selectedId: string | null;
  droppable?: boolean;
  onSelect: () => void;
  onMenu: (event: MouseEvent, card: PlayCard) => void;
  onDoubleClick?: (event: MouseEvent, card: PlayCard) => void;
  onInspect: (card: PlayCard) => void;
  onOpenEvolution: () => void;
  onOpenEnergy: () => void;
}) {
  const attachments = splitPlayAttachments(card);
  const evolved = attachments.evolution.length > 0;
  const evoPulse = useAttachPulse(attachments.evolution.length);
  const toolPulse = useAttachPulse(attachments.tools.length);
  const energyPulse = useAttachPulse(attachments.energy.length);
  const attached = hasPlayAttachments(card);
  const widthClass = attached ? "w-full" : cardClassName;
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `card:${card.instanceId}`,
    disabled: !droppable || !attached,
  });

  if (!attached) {
    return (
      <PlayCardView
        card={card}
        droppable={droppable}
        className={cardClassName}
        selected={selected}
        onSelect={onSelect}
        onMenu={(event) => onMenu(event, card)}
        onDoubleClick={onDoubleClick ? (event) => onDoubleClick(event, card) : undefined}
      />
    );
  }

  return (
    <div
      ref={droppable ? setDropRef : undefined}
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-visible",
        isOver && "rounded-[8px] ring-2 ring-[#00E5FF]",
      )}
    >
      <div className={cn("relative overflow-visible", widthClass)}>
        <EvolutionStack
          evolution={attachments.evolution}
          density={density}
          selectedId={selectedId}
          onOpenHistory={onOpenEvolution}
          onInspect={onInspect}
          onMenu={onMenu}
        />
        <div
          className={cn(
            "relative z-20",
            evolved && "nj-evo-front",
            evoPulse && "nj-evo-pulse",
          )}
        >
          {evolved ? (
            <button
              type="button"
              title="Evolution history"
              className="absolute -top-1.5 -left-1.5 z-30 flex size-5 items-center justify-center rounded-full bg-[#1A0A14] text-[#FF2B87] shadow-[0_0_10px_rgba(255,43,135,0.55)] ring-1 ring-[#FF2B87]"
              onClick={(event) => {
                event.stopPropagation();
                onOpenEvolution();
              }}
            >
              <ChevronUp className="size-3" />
            </button>
          ) : null}
          <PlayCardView
            card={card}
            droppable={false}
            hideAttachments
            className={cn(
              "w-full",
              evolved &&
                "rounded-[8px] shadow-[0_0_16px_rgba(255,43,135,0.45)] ring-1 ring-[#FF2B87]",
            )}
            selected={selected}
            onSelect={onSelect}
            onMenu={(event) => onMenu(event, card)}
            onDoubleClick={onDoubleClick ? (event) => onDoubleClick(event, card) : undefined}
          />
        </div>
        <ToolAttachmentGroup
          tools={attachments.tools}
          density={density}
          selectedId={selectedId}
          pulse={toolPulse}
          onInspect={onInspect}
          onMenu={onMenu}
        />
        {attachments.other.length ? (
          <div
            className={cn(
              "absolute top-[58%] z-30 flex flex-col",
              density === "bench" ? "left-[88%] gap-0.5" : "left-[98%] gap-1",
            )}
          >
            {attachments.other.map((sideCard) => (
              <ToolAttachmentCard
                key={sideCard.instanceId}
                card={sideCard}
                density={density}
                selected={selectedId === sideCard.instanceId}
                tool={false}
                onInspect={() => onInspect(sideCard)}
                onMenu={(event) => onMenu(event, sideCard)}
              />
            ))}
          </div>
        ) : null}
        <EnergyAttachmentGroup
          energy={attachments.energy}
          density={density}
          selectedId={selectedId}
          pulse={energyPulse}
          onOpenViewer={onOpenEnergy}
        />
      </div>
    </div>
  );
}

export function AttachmentViewer({
  open,
  title,
  description,
  cards,
  selectedId,
  onOpenChange,
  onInspect,
  onMenu,
}: {
  open: boolean;
  title: string;
  description: string;
  cards: PlayCard[];
  selectedId: string | null;
  onOpenChange: (open: boolean) => void;
  onInspect: (card: PlayCard) => void;
  onMenu: (event: MouseEvent, card: PlayCard) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] overflow-hidden border border-[#FF275E]/30 bg-[#111827] text-white">
        <DialogHeader>
          <DialogTitle className="text-white">{title}</DialogTitle>
          <DialogDescription className="text-[#A6B0C2]">{description}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60dvh] grid-cols-3 gap-2 overflow-y-auto">
          {cards.map((card, index) => (
            <div key={card.instanceId} className="space-y-1">
              <PlayCardView
                card={{ ...card, faceDown: false, attached: [], evolution: [] }}
                hideAttachments
                className="w-full"
                selected={selectedId === card.instanceId}
                onSelect={() => onInspect(card)}
                onMenu={(event) => onMenu(event, { ...card, faceDown: false })}
              />
              <p className="truncate text-center text-[10px] text-[#A6B0C2]">
                {index + 1}. {card.card.name}
              </p>
            </div>
          ))}
        </div>
        <Button
          size="sm"
          className="bg-[#FF275E] text-white hover:bg-[#FF275E]/85"
          onClick={() => onOpenChange(false)}
        >
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export { ATTACHMENT_COLORS };
