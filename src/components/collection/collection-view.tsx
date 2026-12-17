"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { CardDetailsDialog } from "@/components/deck-builder/card-details-dialog";
import { AddCardDialog } from "@/components/collection/add-card-dialog";
import { CollectionLocationBadge } from "@/components/collection/collection-location-badge";
import { CollectionSortControls } from "@/components/collection/collection-sort-controls";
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
  filterCollectionItemsBySearch,
  useCollectionInfinite,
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
import {
  sortCollectionItems,
  sortNeedsFullLoad,
  type CollectionSortKey,
} from "@/lib/collection/sort";
import { collectionLocationEmphasisClass } from "@/lib/collection/location-style";
import type {
  CollectionItemWithCard,
  CollectionLocation,
} from "@/lib/types/database";
import { cn } from "@/lib/utils";

const LOCATION_PILLS: { id: CollectionLocation | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "binder", label: "Binder" },
  { id: "stash", label: "Stash" },
  { id: "bulk", label: "Bulk" },
];

function LocationPillToggle({
  value,
  onChange,
  className,
}: {
  value: CollectionLocation | "all";
  onChange: (value: CollectionLocation | "all") => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full rounded-lg border bg-background p-0.5 text-xs",
        className,
      )}
    >
      {LOCATION_PILLS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            "shrink-0 rounded-md px-2 py-1.5 font-medium transition-colors sm:px-2.5",
            value === opt.id
              ? opt.id === "all"
                ? "bg-primary text-primary-foreground shadow-sm"
                : collectionLocationEmphasisClass(opt.id)
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function CollectionViewToggle({
  value,
  onChange,
  className,
}: {
  value: "grid" | "list";
  onChange: (value: "grid" | "list") => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex shrink-0 rounded-lg border bg-background p-0.5",
        className,
      )}
    >
      <button
        type="button"
        className={cn(
          "rounded-md p-1.5 transition-colors",
          value === "grid"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
        onClick={() => onChange("grid")}
        aria-label="Grid view"
      >
        <LayoutGrid className="size-4" />
      </button>
      <button
        type="button"
        className={cn(
          "rounded-md p-1.5 transition-colors",
          value === "list"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
        onClick={() => onChange("list")}
        aria-label="List view"
      >
        <List className="size-4" />
      </button>
    </div>
  );
}

export function CollectionView() {
  const [q, setQ] = useState("");
  const [location, setLocation] = useState<CollectionLocation | "all">("all");
  const [filters, setFilters] = useState<CardFilters>(EMPTY_CARD_FILTERS);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sortKeys, setSortKeys] = useState<CollectionSortKey[]>(["updated"]);
  const [detailsItem, setDetailsItem] = useState<CollectionItemWithCard | null>(
    null,
  );

  const loadMoreRef = useRef<HTMLDivElement>(null);

  const { data: sets } = useSets();
  const {
    data: pagesData,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useCollectionInfinite({ location });
  const upsert = useUpsertCollectionItem();
  const remove = useDeleteCollectionItem();

  const filtersOn = hasActiveFilters(filters);
  const filterCount = countActiveFilters(filters);

  const loadedItems = useMemo(
    () => pagesData?.pages.flatMap((page) => page.items) ?? undefined,
    [pagesData],
  );

  const totalRowCount = pagesData?.pages[0]?.totalRowCount ?? null;
  const loadedRowCount = loadedItems?.length ?? 0;

  const filteredItems = useMemo(() => {
    if (!loadedItems) return loadedItems;
    let rows = filterCollectionItemsBySearch(loadedItems, q);
    if (filtersOn) {
      rows = rows.filter((item) => cardMatchesFilters(item.cards, filters));
    }
    return sortCollectionItems(rows, sortKeys);
  }, [loadedItems, q, filters, filtersOn, sortKeys]);

  const totals = useMemo(() => {
    const qty = (filteredItems ?? []).reduce(
      (sum, item) => sum + item.quantity,
      0,
    );
    const unique = new Set((filteredItems ?? []).map((i) => i.card_id)).size;
    return { qty, unique };
  }, [filteredItems]);

  const searching = q.trim().length > 0 || filtersOn;
  const sortingLoaded = sortNeedsFullLoad(sortKeys);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "480px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, filteredItems?.length]);

  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    if (sortingLoaded) {
      void fetchNextPage();
      return;
    }
    if (!searching) return;
    if ((filteredItems?.length ?? 0) >= 12) return;
    void fetchNextPage();
  }, [
    searching,
    sortingLoaded,
    hasNextPage,
    isFetchingNextPage,
    filteredItems?.length,
    fetchNextPage,
  ]);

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
    <div className="space-y-4 sm:space-y-6">
      <header className="-mx-4 border-b bg-card sm:mx-0 sm:border-0 sm:bg-transparent">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:items-end sm:px-0 sm:py-0">
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight sm:text-2xl">
              Collection
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
              <span className="sm:hidden">
                {totals.unique} unique · {totals.qty} total
                {hasNextPage && !searching && totalRowCount != null
                  ? ` · ${loadedRowCount}/${totalRowCount} loaded`
                  : null}
              </span>
              <span className="hidden sm:inline">
                {totals.unique} unique · {totals.qty} total cards across binders,
                stashes, and bulks.
                {hasNextPage && !searching && totalRowCount != null
                  ? ` Showing ${loadedRowCount} of ${totalRowCount} stacks.`
                  : null}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <CsvImportDialog />
            <AddCardDialog />
          </div>
        </div>

        <div className="border-t px-4 py-2 sm:hidden">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-10 rounded-xl pl-9"
              placeholder="Filter owned cards…"
              value={q}
              onValueChange={setQ}
              aria-label="Filter owned cards"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-4 py-2 sm:hidden">
          <div className="min-w-0 overflow-x-auto">
            <LocationPillToggle value={location} onChange={setLocation} />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <CardFilterSheet
              value={filters}
              onApply={setFilters}
              sets={sets}
              trigger="icon"
            />
            <CollectionViewToggle value={view} onChange={setView} />
          </div>
        </div>

        <div className="border-t px-4 py-2 sm:hidden">
          <CollectionSortControls value={sortKeys} onChange={setSortKeys} />
        </div>

        <div className="hidden items-center gap-2 py-4 sm:flex">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Filter owned cards…"
              value={q}
              onValueChange={setQ}
              aria-label="Filter owned cards"
            />
          </div>
          <Select
            value={location}
            onValueChange={(v) =>
              setLocation((v ?? "all") as CollectionLocation | "all")
            }
          >
            <SelectTrigger className="w-[10.5rem]">
              <SelectValue placeholder="Location" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All locations</SelectItem>
              <SelectItem value="binder">Binder</SelectItem>
              <SelectItem value="stash">Stash</SelectItem>
              <SelectItem value="bulk">Bulk</SelectItem>
            </SelectContent>
          </Select>
          <CardFilterSheet value={filters} onApply={setFilters} sets={sets} />
          {filtersOn ? (
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => setFilters(EMPTY_CARD_FILTERS)}
            >
              Clear ({filterCount})
            </button>
          ) : null}
          <CollectionSortControls
            value={sortKeys}
            onChange={setSortKeys}
            className="shrink-0"
          />
          <CollectionViewToggle value={view} onChange={setView} className="ml-auto" />
        </div>
      </header>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading collection…
        </div>
      ) : filteredItems && filteredItems.length > 0 ? (
        <>
          {view === "grid" ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
              {filteredItems.map((item) => (
                <CollectionCardThumb
                  key={item.id}
                  item={item}
                  onOpenDetails={() => setDetailsItem(item)}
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
                  onOpenDetails={() => setDetailsItem(item)}
                  onInc={() => bump(item, 1)}
                  onDec={() => bump(item, -1)}
                  onDelete={() => remove.mutate(item.id)}
                />
              ))}
            </div>
          )}

          {hasNextPage ? (
            <div
              ref={loadMoreRef}
              className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {isFetchingNextPage ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {sortingLoaded ? "Loading collection to sort…" : "Loading more…"}
                </>
              ) : (
                "Scroll for more cards"
              )}
            </div>
          ) : null}
        </>
      ) : loadedItems && loadedItems.length > 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          {hasNextPage && searching ? (
            <>
              <div className="flex items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Searching more of your collection…
              </div>
              <div ref={loadMoreRef} className="h-px w-px" aria-hidden />
            </>
          ) : (
            <>
              <h2 className="text-lg font-medium">No cards match filters</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Try clearing filters or broadening your search.
              </p>
              <Button
                className="mt-4"
                variant="outline"
                onClick={() => {
                  setQ("");
                  setFilters(EMPTY_CARD_FILTERS);
                }}
              >
                Clear filters
              </Button>
            </>
          )}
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

      <CardDetailsDialog
        key={detailsItem?.id ?? "collection-details"}
        card={detailsItem?.cards ?? null}
        collectionItem={detailsItem}
        open={Boolean(detailsItem?.cards)}
        entry="collection-item"
        onOpenChange={(open) => {
          if (!open) setDetailsItem(null);
        }}
      />
    </div>
  );
}

function CollectionCardThumb({
  item,
  onOpenDetails,
  onInc,
  onDec,
  onDelete,
}: {
  item: CollectionItemWithCard;
  onOpenDetails: () => void;
  onInc: () => void;
  onDec: () => void;
  onDelete: () => void;
}) {
  const card = item.cards;

  return (
    <div className="group relative overflow-hidden rounded-md border bg-background shadow-sm">
      <button
        type="button"
        className="block w-full"
        onClick={onOpenDetails}
        aria-label={`View ${card?.name ?? item.card_id} details`}
      >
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

          <CollectionLocationBadge
            location={item.location}
            className="absolute top-1.5 left-1.5 shadow-sm"
          />
        </div>
      </button>

      <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDec();
          }}
          className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10 sm:opacity-0 sm:transition sm:group-hover:opacity-100"
          aria-label="Decrease quantity"
        >
          <Minus className="size-3" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetails();
          }}
          className="min-w-7 rounded-md bg-[oklch(0.55_0.2_25)] px-2 py-0.5 text-center text-xs font-bold text-white shadow-md"
          aria-label={`Quantity ${item.quantity}, view details`}
        >
          {item.quantity}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInc();
          }}
          className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10 sm:opacity-0 sm:transition sm:group-hover:opacity-100"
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
  onOpenDetails,
  onInc,
  onDec,
  onDelete,
}: {
  item: CollectionItemWithCard;
  onOpenDetails: () => void;
  onInc: () => void;
  onDec: () => void;
  onDelete: () => void;
}) {
  const card = item.cards;

  return (
    <div className="group flex items-center gap-3 rounded-md border bg-background px-2 py-1.5">
      <button
        type="button"
        onClick={onOpenDetails}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-label={`View ${card?.name ?? item.card_id} details`}
      >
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
            <CollectionLocationBadge location={item.location} className="text-[10px]" />
            {" · "}
            {card?.sets?.ptcgo_code || card?.set_id} {card?.number}
            {card?.rarity ? ` · ${card.rarity}` : ""}
          </div>
        </div>
      </button>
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
