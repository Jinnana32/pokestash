"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Library, Loader2, Plus, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCardSearch } from "@/hooks/use-card-search";
import { useAddToCollection, useCollection } from "@/hooks/use-collection";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { CardWithSet } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export type CardAvailability = {
  owned: number;
  placed: number;
  available: number;
};

type SortKey = "newest" | "name" | "set" | "rarity";

const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest",
  name: "Name",
  set: "Set & number",
  rarity: "Rarity",
};

const SUPERTYPE_LABELS: Record<string, string> = {
  all: "All types",
  "Pokémon": "Pokémon",
  Trainer: "Trainer",
  Energy: "Energy",
};

export type LibraryDragData = { kind: "library"; card: CardWithSet };

export function libraryDropId(variant: string) {
  return `library-${variant}`;
}

export function BinderCardLibrary({
  variant,
  availabilityFor,
  onPick,
}: {
  variant: "desktop" | "sheet";
  availabilityFor: (cardId: string) => CardAvailability;
  onPick: (card: CardWithSet) => void;
}) {
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [ownership, setOwnership] = useState<"owned" | "unowned">("owned");
  const [supertype, setSupertype] = useState("all");
  const [setId, setSetId] = useState("all");
  const [rarity, setRarity] = useState("all");
  const [sort, setSort] = useState<SortKey>("newest");

  const { data: items, isLoading } = useCollection();
  const { setNodeRef, isOver } = useDroppable({
    id: libraryDropId(variant),
    data: { kind: "library" },
  });

  const owned = useMemo(() => {
    const byCard = new Map<string, { card: CardWithSet; updatedAt: string }>();
    for (const item of items ?? []) {
      if (!item.cards) continue;
      const prev = byCard.get(item.card_id);
      if (!prev || item.updated_at > prev.updatedAt) {
        byCard.set(item.card_id, { card: item.cards, updatedAt: item.updated_at });
      }
    }
    return Array.from(byCard.values());
  }, [items]);

  const ownedIds = useMemo(() => owned.map((o) => o.card.id), [owned]);

  const setOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const { card } of owned) map.set(card.set_id, card.sets?.name ?? card.set_id);
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [owned]);

  const rarityOptions = useMemo(() => {
    const set = new Set<string>();
    for (const { card } of owned) if (card.rarity) set.add(card.rarity);
    return Array.from(set).sort();
  }, [owned]);

  const ownedFiltered = useMemo(() => {
    const needle = debouncedQ.trim().toLowerCase();
    const rows = owned.filter(({ card }) => {
      if (supertype !== "all" && card.supertype !== supertype) return false;
      if (setId !== "all" && card.set_id !== setId) return false;
      if (rarity !== "all" && card.rarity !== rarity) return false;
      if (!needle) return true;
      return (
        card.name.toLowerCase().includes(needle) ||
        card.id.toLowerCase().includes(needle) ||
        card.number.toLowerCase() === needle
      );
    });
    return rows
      .sort((a, b) => {
        if (sort === "name") return a.card.name.localeCompare(b.card.name);
        if (sort === "set") {
          return (
            a.card.set_id.localeCompare(b.card.set_id) ||
            a.card.number.localeCompare(b.card.number, undefined, { numeric: true })
          );
        }
        if (sort === "rarity") return (a.card.rarity ?? "").localeCompare(b.card.rarity ?? "");
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .map((r) => r.card);
  }, [owned, debouncedQ, supertype, setId, rarity, sort]);

  const { data: unownedCards, isFetching: unownedFetching } = useCardSearch({
    q: ownership === "unowned" ? debouncedQ : "",
    supertype: supertype === "all" ? undefined : supertype,
    setId: ownership === "unowned" && setId !== "all" ? setId : undefined,
    ownership: "unowned",
    ownedIds,
    limit: 36,
  });

  const cards = ownership === "owned" ? ownedFiltered : (unownedCards ?? []);
  const loading = ownership === "owned" ? isLoading : unownedFetching;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex h-full min-h-0 flex-col transition-colors",
        isOver && "bg-destructive/5",
      )}
    >
      <div className="shrink-0 space-y-2.5 border-b p-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Library className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold leading-tight">Card library</h2>
            <p className="text-[11px] text-muted-foreground">
              Add cards from your collection to this binder.
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={ownership === "owned" ? "Search your cards…" : "Search the TCG database…"}
            value={q}
            onValueChange={setQ}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Select value={supertype} onValueChange={(v) => setSupertype(v ?? "all")}>
            <SelectTrigger className="w-full">
              <SelectValue>{(v: string) => SUPERTYPE_LABELS[v] ?? v}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SUPERTYPE_LABELS).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={setId} onValueChange={(v) => setSetId(v ?? "all")}>
            <SelectTrigger className="w-full">
              <SelectValue>
                {(v: string) =>
                  v === "all" ? "All sets" : (setOptions.find(([id]) => id === v)?.[1] ?? v)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sets</SelectItem>
              {setOptions.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={rarity} onValueChange={(v) => setRarity(v ?? "all")}>
            <SelectTrigger className="w-full" disabled={ownership === "unowned"}>
              <SelectValue>{(v: string) => (v === "all" ? "All rarities" : v)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All rarities</SelectItem>
              {rarityOptions.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="inline-flex rounded-lg border bg-background p-0.5 text-xs">
            {(["owned", "unowned"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setOwnership(opt)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1 font-medium capitalize transition-colors",
                  ownership === opt
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {loading ? "Loading…" : `${cards.length} ${cards.length === 1 ? "card" : "cards"}`}
          </span>
          {ownership === "owned" ? (
            <Select value={sort} onValueChange={(v) => setSort((v ?? "newest") as SortKey)}>
              <SelectTrigger size="sm" className="h-7 w-auto gap-1 border-0 bg-transparent px-1 text-xs shadow-none">
                <SelectValue>{(v: SortKey) => `Sort: ${SORT_LABELS[v]}`}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {Object.entries(SORT_LABELS).map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-3">
          {loading && cards.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading cards…
            </div>
          ) : cards.length === 0 ? (
            <EmptyLibrary ownership={ownership} hasQuery={debouncedQ.trim().length >= 2} ownedCount={owned.length} />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {cards.map((card) =>
                ownership === "owned" ? (
                  <LibraryCard
                    key={card.id}
                    variant={variant}
                    card={card}
                    availability={availabilityFor(card.id)}
                    onPick={() => onPick(card)}
                  />
                ) : (
                  <UnownedCard key={card.id} card={card} />
                ),
              )}
            </div>
          )}
        </div>
      </ScrollArea>

      <p className="shrink-0 border-t px-3 py-2 text-[11px] text-muted-foreground">
        Click or drag cards into slots. Drag a slot back here to remove it.
      </p>
    </div>
  );
}

function EmptyLibrary({
  ownership,
  hasQuery,
  ownedCount,
}: {
  ownership: "owned" | "unowned";
  hasQuery: boolean;
  ownedCount: number;
}) {
  let message = "No cards match these filters.";
  if (ownership === "owned" && ownedCount === 0) {
    message = "Your collection is empty. Add cards on the Collection page first.";
  } else if (ownership === "unowned" && !hasQuery) {
    message = "Search by name to browse cards you don't own yet.";
  }
  return <p className="py-14 text-center text-sm text-muted-foreground">{message}</p>;
}

function LibraryCard({
  variant,
  card,
  availability,
  onPick,
}: {
  variant: string;
  card: CardWithSet;
  availability: CardAvailability;
  onPick: () => void;
}) {
  const exhausted = availability.available <= 0;
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: `lib-${variant}-${card.id}`,
    data: { kind: "library", card } satisfies LibraryDragData,
    disabled: exhausted,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={onPick}
      disabled={exhausted}
      title={
        exhausted
          ? `All ${availability.owned} owned ${availability.owned === 1 ? "copy is" : "copies are"} already in binders`
          : `${card.name} · ${availability.available} of ${availability.owned} available`
      }
      className={cn(
        "group relative touch-none overflow-hidden rounded-md border bg-background text-left transition",
        exhausted ? "cursor-not-allowed opacity-45 grayscale" : "cursor-grab hover:border-primary/60 hover:shadow-sm",
        isDragging && "opacity-30",
      )}
    >
      <div className="relative aspect-[245/342] bg-muted/30">
        {card.image_small ? (
          <Image
            src={card.image_small}
            alt={card.name}
            fill
            sizes="110px"
            className="object-cover"
            unoptimized
            draggable={false}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-1 text-center text-[10px]">
            {card.name}
          </div>
        )}
        <span
          className={cn(
            "absolute top-1 left-1 rounded px-1 py-0.5 text-[9px] font-semibold shadow-sm",
            exhausted ? "bg-muted text-muted-foreground" : "bg-background/95 text-foreground",
          )}
        >
          {availability.available}/{availability.owned}
        </span>
      </div>
      <div className="line-clamp-1 px-1.5 py-1 text-[10px] font-medium">{card.name}</div>
    </button>
  );
}

function UnownedCard({ card }: { card: CardWithSet }) {
  const add = useAddToCollection();
  return (
    <div className="group relative overflow-hidden rounded-md border border-dashed bg-background">
      <div className="relative aspect-[245/342] bg-muted/30 opacity-50 grayscale">
        {card.image_small ? (
          <Image src={card.image_small} alt={card.name} fill sizes="110px" className="object-cover" unoptimized />
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => add.mutate({ cardId: card.id, quantity: 1 })}
        disabled={add.isPending}
        className="absolute inset-x-1 bottom-7 flex items-center justify-center gap-1 rounded-md bg-primary px-1.5 py-1 text-[10px] font-medium text-primary-foreground opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
      >
        {add.isPending ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
        Collection
      </button>
      <div className="line-clamp-1 px-1.5 py-1 text-[10px] font-medium text-muted-foreground">{card.name}</div>
    </div>
  );
}
