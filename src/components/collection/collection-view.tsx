"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import { CardFilterSheet } from "@/components/cards/card-filter-sheet";
import { AddCardDialog } from "@/components/collection/add-card-dialog";
import { CsvImportDialog } from "@/components/collection/csv-import-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCollection,
  useDeleteCollectionItem,
  useUpsertCollectionItem,
} from "@/hooks/use-collection";
import { useSets } from "@/hooks/use-sets";
import {
  EMPTY_CARD_FILTERS,
  cardMatchesFilters,
  countActiveFilters,
  hasActiveFilters,
  type CardFilters,
} from "@/lib/cards/filters";
import type {
  CollectionItemWithCard,
  CollectionLocation,
} from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function CollectionView() {
  const [q, setQ] = useState("");
  const [location, setLocation] = useState<CollectionLocation | "all">("all");
  const [filters, setFilters] = useState<CardFilters>(EMPTY_CARD_FILTERS);
  const [view, setView] = useState<"grid" | "list">("grid");

  const { data: sets } = useSets();
  const { data: items, isLoading } = useCollection({
    q,
    location,
  });
  const upsert = useUpsertCollectionItem();
  const remove = useDeleteCollectionItem();

  const filtersOn = hasActiveFilters(filters);
  const filterCount = countActiveFilters(filters);

  const filteredItems = useMemo(() => {
    if (!items) return items;
    if (!filtersOn) return items;
    return items.filter((item) => cardMatchesFilters(item.cards, filters));
  }, [items, filters, filtersOn]);

  const totals = useMemo(() => {
    const qty = (filteredItems ?? []).reduce(
      (sum, item) => sum + item.quantity,
      0,
    );
    const unique = new Set((filteredItems ?? []).map((i) => i.card_id)).size;
    return { qty, unique };
  }, [filteredItems]);

  function bump(item: CollectionItemWithCard, delta: number) {
    const next = item.quantity + delta;
    if (next <= 0) {
      remove.mutate(item.id);
      return;
    }
    upsert.mutate({
      cardId: item.card_id,
      quantity: next,
      location: item.location,
      notes: item.notes ?? undefined,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {totals.unique} unique · {totals.qty} total cards across binders,
            stashes, and bulks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CsvImportDialog />
          <AddCardDialog />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_160px_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Filter owned cards…"
              value={q}
              onValueChange={setQ}
            />
          </div>
          <Select
            value={location}
            onValueChange={(v) =>
              setLocation((v ?? "all") as CollectionLocation | "all")
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="Location" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All locations</SelectItem>
              <SelectItem value="binder">Binder</SelectItem>
              <SelectItem value="stash">Stash</SelectItem>
              <SelectItem value="bulk">Bulk</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <CardFilterSheet
              value={filters}
              onApply={setFilters}
              sets={sets}
            />
            {filtersOn ? (
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline"
                onClick={() => setFilters(EMPTY_CARD_FILTERS)}
              >
                Clear ({filterCount})
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 rounded-md border p-0.5 self-start sm:self-auto">
          <button
            type="button"
            className={cn(
              "rounded p-1.5",
              view === "grid" ? "bg-secondary" : "text-muted-foreground",
            )}
            onClick={() => setView("grid")}
            aria-label="Grid view"
          >
            <LayoutGrid className="size-3.5" />
          </button>
          <button
            type="button"
            className={cn(
              "rounded p-1.5",
              view === "list" ? "bg-secondary" : "text-muted-foreground",
            )}
            onClick={() => setView("list")}
            aria-label="List view"
          >
            <List className="size-3.5" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading collection…
        </div>
      ) : filteredItems && filteredItems.length > 0 ? (
        view === "grid" ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
            {filteredItems.map((item) => (
              <CollectionCardThumb
                key={item.id}
                item={item}
                onInc={() => bump(item, 1)}
                onDec={() => bump(item, -1)}
                onDelete={() => remove.mutate(item.id)}
              />
            ))}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-1.5">
            {filteredItems.map((item) => (
              <CollectionCardRow
                key={item.id}
                item={item}
                onInc={() => bump(item, 1)}
                onDec={() => bump(item, -1)}
                onDelete={() => remove.mutate(item.id)}
              />
            ))}
          </div>
        )
      ) : items && items.length > 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          <h2 className="text-lg font-medium">No cards match filters</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Try clearing filters or broadening your search.
          </p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => setFilters(EMPTY_CARD_FILTERS)}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          <h2 className="text-lg font-medium">No cards yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Search TCGdex to add cards, or import a CSV using TCGdex card ids
            (e.g. sv03-125). Cards are saved into your collection as you add
            them.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <CsvImportDialog />
            <AddCardDialog />
          </div>
        </div>
      )}
    </div>
  );
}

function CollectionCardThumb({
  item,
  onInc,
  onDec,
  onDelete,
}: {
  item: CollectionItemWithCard;
  onInc: () => void;
  onDec: () => void;
  onDelete: () => void;
}) {
  const card = item.cards;

  return (
    <div className="group relative overflow-hidden rounded-md border bg-background shadow-sm">
      <button type="button" className="block w-full" onClick={onInc}>
        <div className="relative aspect-[245/342] bg-muted/30">
          {card?.image_small ? (
            <Image
              src={card.image_small}
              alt={card.name}
              fill
              sizes="160px"
              className="object-cover"
              unoptimized
            />
          ) : (
            <div className="flex h-full items-center justify-center p-2 text-center text-xs">
              {card?.name ?? item.card_id}
            </div>
          )}

          <span className="absolute top-1.5 left-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[9px] font-medium capitalize text-muted-foreground shadow-sm">
            {item.location}
          </span>
        </div>
      </button>

      {/* Qty badge — always visible; +/− + delete on hover */}
      <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDec();
          }}
          className="flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground opacity-0 shadow transition group-hover:opacity-100"
          aria-label="Decrease quantity"
        >
          <Minus className="size-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInc();
          }}
          className="min-w-7 rounded-md bg-[oklch(0.55_0.2_25)] px-2 py-0.5 text-center text-xs font-bold text-white shadow-md"
          aria-label={`Quantity ${item.quantity}`}
        >
          {item.quantity}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInc();
          }}
          className="flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground opacity-0 shadow transition group-hover:opacity-100"
          aria-label="Increase quantity"
        >
          <Plus className="size-3" />
        </button>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="absolute top-1.5 right-1.5 z-10 flex size-6 items-center justify-center rounded-full bg-background/90 text-destructive opacity-0 shadow transition group-hover:opacity-100"
        aria-label="Remove from collection"
      >
        <Trash2 className="size-3" />
      </button>
    </div>
  );
}

function CollectionCardRow({
  item,
  onInc,
  onDec,
  onDelete,
}: {
  item: CollectionItemWithCard;
  onInc: () => void;
  onDec: () => void;
  onDelete: () => void;
}) {
  const card = item.cards;

  return (
    <div className="group flex items-center gap-3 rounded-md border bg-background px-2 py-1.5">
      <div className="relative size-12 shrink-0 overflow-hidden rounded">
        {card?.image_small ? (
          <Image
            src={card.image_small}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          {card?.name ?? item.card_id}
        </div>
        <div className="text-[10px] text-muted-foreground">
          <span className="capitalize">{item.location}</span>
          {" · "}
          {card?.sets?.ptcgo_code || card?.set_id} {card?.number}
          {card?.rarity ? ` · ${card.rarity}` : ""}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <Button size="icon-sm" variant="ghost" onClick={onDec}>
          <Minus className="size-3" />
        </Button>
        <span className="w-5 text-center text-sm font-semibold">
          {item.quantity}
        </span>
        <Button size="icon-sm" variant="ghost" onClick={onInc}>
          <Plus className="size-3" />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          className="text-destructive opacity-0 transition group-hover:opacity-100"
          onClick={onDelete}
        >
          <Trash2 className="size-3" />
        </Button>
      </div>
    </div>
  );
}
