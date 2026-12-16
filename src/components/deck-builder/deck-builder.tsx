"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardCopy,
  Eye,
  ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  Play,
  Plus,
  Search,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";

import { CoverPickerDialog } from "@/components/binders/cover-picker-dialog";
import { CardFilterSheet } from "@/components/cards/card-filter-sheet";
import {
  AddToCollectionPopover,
  CopyPips,
} from "@/components/deck-builder/add-to-collection-popover";
import { CardDetailsDialog } from "@/components/deck-builder/card-details-dialog";
import { DeckCover } from "@/components/deck-builder/deck-cover";
import { TournamentListDialog } from "@/components/deck-builder/tournament-list-dialog";
import { ViewDeckDialog } from "@/components/deck-builder/view-deck-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCardSearch,
  type OwnershipFilter,
} from "@/hooks/use-card-search";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useOwnedQuantityMap } from "@/hooks/use-collection";
import {
  maxCopiesForCard,
  pickFallbackCover,
  useDeck,
  useDeckCards,
  useSetDeckCardQuantity,
  useUpdateDeck,
} from "@/hooks/use-decks";
import { useSets } from "@/hooks/use-sets";
import {
  EMPTY_CARD_FILTERS,
  countActiveFilters,
  hasActiveFilters,
  type CardFilters,
} from "@/lib/cards/filters";
import {
  computeMissing,
  deckCounts,
  exportDecklistText,
} from "@/lib/decks/export";
import type { CardWithSet, DeckCardWithCard, DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

function OwnershipToggle({
  value,
  onChange,
  className,
}: {
  value: OwnershipFilter;
  onChange: (value: OwnershipFilter) => void;
  className?: string;
}) {
  const options: { id: OwnershipFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "owned", label: "Owned" },
    { id: "unowned", label: "Unowned" },
  ];
  return (
    <div
      className={cn(
        "inline-flex rounded-md border bg-background p-0.5 text-xs",
        className,
      )}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            "rounded px-2 py-1 font-medium transition-colors",
            value === opt.id
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function DeckBuilder({ deckId }: { deckId: string }) {
  const { data: deck, isLoading: deckLoading } = useDeck(deckId);
  const { data: deckCards, isLoading: cardsLoading } = useDeckCards(deckId);
  const { data: ownedMap } = useOwnedQuantityMap();
  const { data: sets } = useSets();
  const updateDeck = useUpdateDeck(deckId);
  const setQty = useSetDeckCardQuantity(deckId);

  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 350);
  const [filters, setFilters] = useState<CardFilters>(EMPTY_CARD_FILTERS);
  const [searchOwnership, setSearchOwnership] =
    useState<OwnershipFilter>("all");
  const [deckOwnership, setDeckOwnership] = useState<OwnershipFilter>("all");
  const [draftMode, setDraftMode] = useState(true);
  const [deckView, setDeckView] = useState<"grid" | "list">("grid");
  const [deckName, setDeckName] = useState("");
  const [coverOpen, setCoverOpen] = useState(false);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [detailsCard, setDetailsCard] = useState<CardWithSet | null>(null);

  useEffect(() => {
    if (deck?.name) setDeckName(deck.name);
  }, [deck?.name]);

  const ownedIds = useMemo(
    () => (ownedMap ? Array.from(ownedMap.keys()) : []),
    [ownedMap],
  );

  const filtersOn = hasActiveFilters(filters);
  const filterCount = countActiveFilters(filters);

  const { data: catalog, isFetching } = useCardSearch({
    q: debouncedQ,
    filters,
    ownership: searchOwnership,
    ownedIds,
    limit: 60,
  });

  const deckQtyByCard = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of deckCards ?? []) {
      map.set(row.card_id, row.quantity);
    }
    return map;
  }, [deckCards]);

  const counts = useMemo(() => deckCounts(deckCards ?? []), [deckCards]);
  const fallbackCover = useMemo(() => pickFallbackCover(deckCards ?? []), [deckCards]);
  const coverCards = useMemo(() => (deckCards ?? []).map((row) => row.cards), [deckCards]);
  const setCover = (url: string | null) =>
    updateDeck.mutate(
      { cover_image_url: url },
      {
        onSuccess: () => toast.success(url ? "Deck cover updated" : "Deck cover removed"),
        onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't update cover"),
      },
    );
  const missing = useMemo(
    () => computeMissing(deckCards ?? [], ownedMap ?? new Map()),
    [deckCards, ownedMap],
  );

  const sortedDeckCards = useMemo(() => {
    let rows = [...(deckCards ?? [])];
    if (deckOwnership !== "all") {
      rows = rows.filter((row) => {
        const owned = (ownedMap?.get(row.card_id) ?? 0) > 0;
        return deckOwnership === "owned" ? owned : !owned;
      });
    }
    const order = (s: string) =>
      s === "Pokémon" || s === "Pokemon" ? 0 : s === "Trainer" ? 1 : 2;
    return rows.sort((a, b) => {
      const byType = order(a.cards.supertype) - order(b.cards.supertype);
      if (byType !== 0) return byType;
      return a.cards.name.localeCompare(b.cards.name);
    });
  }, [deckCards, deckOwnership, ownedMap]);

  function bump(cardId: string, delta: number, card: CardWithSet, ensureCard = false) {
    const current = deckQtyByCard.get(cardId) ?? 0;
    const next = current + delta;
    if (next > 0) {
      const max = maxCopiesForCard(card);
      if (next > max) {
        toast.error(`Max ${max} copies of ${card.name}`);
        return;
      }
      const owned = ownedMap?.get(cardId) ?? 0;
      if (!draftMode && next > owned) {
        toast.error("Not enough copies in your collection");
        return;
      }
    }
    // Optimistic — don't await
    setQty.mutate({
      cardId,
      quantity: next,
      ensureCard: ensureCard && current === 0 && next > 0,
      cardMeta: card,
      cardPreview: card,
    });
  }

  function copyList() {
    const text = exportDecklistText(deckCards ?? []);
    void navigator.clipboard.writeText(text);
    toast.success("Decklist copied");
  }

  if (deckLoading || cardsLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Opening builder…
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-muted-foreground">Deck not found.</p>
        <Button variant="outline" render={<Link href="/decks">Back to decks</Link>} />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[oklch(0.97_0.01_200)]">
      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Button
          variant="ghost"
          size="icon-sm"
          render={
            <Link href="/decks" aria-label="Back to decks">
              <ArrowLeft className="size-4" />
            </Link>
          }
        />
        <button
          type="button"
          onClick={() => setCoverOpen(true)}
          className="group relative shrink-0 overflow-hidden rounded-[4px]"
          aria-label="Change deck cover"
          title="Change deck cover"
        >
          <DeckCover
            src={deck.cover_image_url ?? fallbackCover}
            name={deck.name}
            className="h-9 w-[26px] rounded-[4px]"
            sizes="32px"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
            <ImageIcon className="size-3.5" />
          </span>
        </button>
        <Input
          className="h-8 max-w-[220px] font-semibold"
          value={deckName}
          onValueChange={setDeckName}
          onBlur={() => {
            const next = deckName.trim();
            if (next && next !== deck.name) updateDeck.mutate({ name: next });
          }}
        />
        <Select
          value={deck.format}
          onValueChange={(v) => {
            if (!v) return;
            updateDeck.mutate({ format: v as DeckFormat });
          }}
        >
          <SelectTrigger className="h-8 w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="standard">Standard</SelectItem>
            <SelectItem value="expanded">Expanded</SelectItem>
          </SelectContent>
        </Select>

        <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <span className="text-sm tabular-nums text-muted-foreground">
          <span
            className={cn(
              "font-semibold",
              counts.total === 60 ? "text-foreground" : "text-amber-700",
            )}
          >
            {counts.total}
          </span>
          /60 cards
        </span>
        <span className="hidden text-xs text-muted-foreground md:inline">
          {counts.pokemon} Pokémon · {counts.trainer} Trainer · {counts.energy}{" "}
          Energy
        </span>
        {missing.length > 0 ? (
          <Badge variant="destructive" className="hidden sm:inline-flex">
            {missing.length} missing
          </Badge>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="hidden items-center gap-1.5 text-xs sm:flex">
            <Checkbox
              checked={draftMode}
              onCheckedChange={(v) => setDraftMode(Boolean(v))}
            />
            Draft
          </label>
          <OwnershipToggle
            value={deckOwnership}
            onChange={setDeckOwnership}
          />
          <div className="flex rounded-md border p-0.5">
            <button
              type="button"
              className={cn(
                "rounded p-1",
                deckView === "grid" ? "bg-secondary" : "text-muted-foreground",
              )}
              onClick={() => setDeckView("grid")}
              aria-label="Grid view"
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              type="button"
              className={cn(
                "rounded p-1",
                deckView === "list" ? "bg-secondary" : "text-muted-foreground",
              )}
              onClick={() => setDeckView("list")}
              aria-label="List view"
            >
              <List className="size-3.5" />
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setViewOpen(true)}>
            <Eye className="size-3.5" />
            View
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/decks/${deck.id}/play`} />}
          >
            <Play className="size-3.5" />
            Play
          </Button>
          <Button variant="outline" size="sm" onClick={copyList}>
            <ClipboardCopy className="size-3.5" />
            Export
          </Button>
        </div>
      </div>

      {/* Limitless-style split: deck left, search right */}
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* LEFT: deck workspace */}
        <section className="min-h-0 overflow-hidden border-r bg-card/40">
          <ScrollArea className="h-full">
            <div className="p-4">
              {!counts.total ? (
                <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium">Empty deck</p>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    Search on the right and click a card to add it. Click the
                    quantity badge to bump copies.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => setTournamentOpen(true)}
                  >
                    <Trophy className="size-4 text-amber-600" />
                    Start from a tournament list
                  </Button>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Creates a new deck from an official event list.
                  </p>
                </div>
              ) : sortedDeckCards.length === 0 ? (
                <div className="flex min-h-[40vh] flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium">No cards match filter</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Try switching ownership filter to All.
                  </p>
                </div>
              ) : deckView === "grid" ? (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                  {sortedDeckCards.map((row) => (
                    <DeckCardThumb
                      key={row.id}
                      row={row}
                      owned={ownedMap?.get(row.card_id) ?? 0}
                      onInc={() => bump(row.card_id, 1, row.cards, false)}
                      onDec={() => bump(row.card_id, -1, row.cards, false)}
                      onOpenDetails={() => setDetailsCard(row.cards)}
                      isCover={
                        !!deck.cover_image_url &&
                        [row.cards.image_large, row.cards.image_small].includes(
                          deck.cover_image_url,
                        )
                      }
                      onSetCover={() =>
                        setCover(row.cards.image_large ?? row.cards.image_small)
                      }
                    />
                  ))}
                </div>
              ) : (
                <DeckListView
                  rows={sortedDeckCards}
                  ownedMap={ownedMap ?? new Map()}
                  onInc={(row) => bump(row.card_id, 1, row.cards, false)}
                  onDec={(row) => bump(row.card_id, -1, row.cards, false)}
                  onOpenDetails={(row) => setDetailsCard(row.cards)}
                />
              )}
            </div>
          </ScrollArea>
        </section>

        {/* RIGHT: search sidebar */}
        <aside className="flex min-h-0 flex-col bg-card">
          <Tabs defaultValue="search" className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 border-b px-3 pt-2">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="search">Card Search</TabsTrigger>
                <TabsTrigger value="missing">
                  Missing
                  {missing.length ? (
                    <Badge className="ml-1 h-5 px-1.5" variant="destructive">
                      {missing.length}
                    </Badge>
                  ) : null}
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent
              value="search"
              className="mt-0 flex min-h-0 flex-1 flex-col data-[hidden]:hidden"
            >
              <div className="shrink-0 space-y-2 border-b p-3">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Search cards…"
                    value={q}
                    onValueChange={setQ}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <OwnershipToggle
                    value={searchOwnership}
                    onChange={setSearchOwnership}
                    className="min-w-0 flex-1 [&>button]:flex-1"
                  />
                  <CardFilterSheet
                    value={filters}
                    onApply={setFilters}
                    sets={sets}
                  />
                </div>
                {filtersOn ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                      {filterCount} active
                    </span>
                    <button
                      type="button"
                      className="text-[10px] font-medium text-primary hover:underline"
                      onClick={() => setFilters(EMPTY_CARD_FILTERS)}
                    >
                      Clear
                    </button>
                  </div>
                ) : null}
                {debouncedQ.trim().length >= 2 || filtersOn ? (
                  <p className="text-xs text-muted-foreground">
                    {isFetching
                      ? "Searching…"
                      : `${catalog?.length ?? 0} cards found`}
                  </p>
                ) : null}
              </div>

              <ScrollArea className="min-h-0 flex-1">
                <div className="p-3">
                  {isFetching && !(catalog?.length) ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      Searching…
                    </div>
                  ) : catalog && catalog.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {catalog.map((card) => {
                        const owned = ownedMap?.get(card.id) ?? 0;
                        const inDeck = deckQtyByCard.get(card.id) ?? 0;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => bump(card.id, 1, card, true)}
                            className={cn(
                              "group relative overflow-hidden rounded-md border bg-background text-left transition hover:border-primary/60",
                              owned === 0 && "opacity-50 grayscale",
                            )}
                          >
                            <div className="relative aspect-[245/342] bg-muted/30">
                              {card.image_small ? (
                                <Image
                                  src={card.image_small}
                                  alt={card.name}
                                  fill
                                  sizes="120px"
                                  className="object-cover"
                                  unoptimized
                                />
                              ) : null}
                              {inDeck > 0 ? (
                                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow">
                                  {inDeck}
                                </span>
                              ) : null}
                            </div>
                            <div className="line-clamp-1 px-1.5 py-1 text-[10px] font-medium">
                              {card.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-16 text-center text-sm text-muted-foreground">
                      Type a name or apply filters to search TCGdex.
                    </p>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="missing" className="mt-0 min-h-0 flex-1 overflow-auto p-3">
              {missing.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  You own everything in this deck.
                </p>
              ) : (
                <ul className="space-y-2">
                  {missing.map((item) => (
                    <li
                      key={item.cardId}
                      className="flex items-center justify-between gap-2 rounded-md border border-dashed px-2 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.name}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {item.setLabel} {item.number} · own {item.owned}
                        </div>
                      </div>
                      <Badge variant="destructive">need {item.needed}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <CoverPickerDialog
        open={coverOpen}
        onOpenChange={setCoverOpen}
        value={deck.cover_image_url}
        onSelect={setCover}
        cards={coverCards}
        description="Pick a card from this deck. Without a cover, the deck's most-played Pokémon is used."
      />
      <TournamentListDialog
        open={tournamentOpen}
        onOpenChange={setTournamentOpen}
        defaultFormat={deck.format}
      />
      <ViewDeckDialog
        deckId={deck.id}
        deckName={deck.name}
        coverUrl={deck.cover_image_url ?? fallbackCover}
        open={viewOpen}
        onOpenChange={setViewOpen}
      />
      <CardDetailsDialog
        key={detailsCard?.id ?? "card-details"}
        card={detailsCard}
        open={!!detailsCard}
        entry="deck"
        deckQuantities={deckQtyByCard}
        onAddToDeck={(card) => bump(card.id, 1, card, true)}
        onOpenChange={(open) => {
          if (!open) setDetailsCard(null);
        }}
      />
    </div>
  );
}

function DeckCardThumb({
  row,
  owned,
  isCover,
  onInc,
  onDec,
  onSetCover,
  onOpenDetails,
}: {
  row: DeckCardWithCard;
  owned: number;
  isCover: boolean;
  onInc: () => void;
  onDec: () => void;
  onSetCover: () => void;
  onOpenDetails: () => void;
}) {
  const short = owned < row.quantity;
  const needsCollection = owned < row.quantity + 1;
  const collectionTarget = owned < row.quantity ? row.quantity : row.quantity + 1;
  const plusButton = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!needsCollection) onInc();
      }}
      className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10"
      aria-label={
        needsCollection ? `Add ${row.cards.name} to collection` : `Increase ${row.cards.name}`
      }
    >
      <Plus className="size-3" />
    </button>
  );
  return (
    <div className="group relative overflow-hidden rounded-md border bg-background shadow-sm">
      <button
        type="button"
        className="block w-full"
        onClick={onOpenDetails}
        aria-label={`View ${row.cards.name} details`}
      >
        <div
          className={cn(
            "relative aspect-[245/342] bg-muted/30 transition",
            short && "opacity-55 grayscale",
          )}
        >
          {row.cards.image_small ? (
            <Image
              src={row.cards.image_small}
              alt={row.cards.name}
              fill
              sizes="160px"
              className="object-cover"
              unoptimized
            />
          ) : (
            <div className="flex h-full items-center justify-center p-2 text-center text-xs">
              {row.cards.name}
            </div>
          )}
        </div>
      </button>

      {(row.cards.image_large || row.cards.image_small) && (
        <button
          type="button"
          onClick={onSetCover}
          disabled={isCover}
          aria-label={isCover ? "Deck cover" : `Set ${row.cards.name} as deck cover`}
          title={isCover ? "Deck cover" : "Set as deck cover"}
          className={cn(
            "absolute top-1.5 right-1.5 z-10 flex size-6 items-center justify-center rounded-full bg-background/90 shadow-sm transition",
            isCover
              ? "text-primary opacity-100"
              : "opacity-0 group-hover:opacity-100 hover:text-primary focus-visible:opacity-100",
          )}
        >
          <ImageIcon className="size-3.5" />
        </button>
      )}

      {short ? (
        <>
          <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDec();
              }}
              className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10"
              aria-label={
                row.quantity === 1
                  ? `Remove ${row.cards.name} from deck`
                  : `Decrease ${row.cards.name}`
              }
            >
              <Minus className="size-3" />
            </button>
            <div
              className="flex flex-col items-center gap-1 rounded-md bg-background/90 px-2 py-1 shadow-md"
              aria-label={`Deck runs ${row.quantity}, you own ${owned}`}
            >
              <span className="text-xs leading-none font-bold text-muted-foreground tabular-nums">
                {row.quantity}
              </span>
              <CopyPips total={row.quantity} owned={owned} className="max-w-16" />
            </div>
            {needsCollection ? (
              <AddToCollectionPopover
                card={row.cards}
                deckQty={collectionTarget}
                owned={owned}
                trigger={plusButton}
              />
            ) : (
              plusButton
            )}
          </div>
        </>
      ) : (
        // Limitless-style qty badge
      <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDec();
          }}
          className="flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground shadow sm:opacity-0 sm:transition sm:group-hover:opacity-100"
          aria-label="Decrease"
        >
          <Minus className="size-3" />
        </button>
        {needsCollection ? (
          <AddToCollectionPopover
            card={row.cards}
            deckQty={collectionTarget}
            owned={owned}
            trigger={
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="min-w-7 rounded-md bg-[oklch(0.55_0.2_25)] px-2 py-0.5 text-center text-xs font-bold text-white shadow-md"
                aria-label={`Quantity ${row.quantity}, add ${row.cards.name} to collection`}
              >
                {row.quantity}
              </button>
            }
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInc();
            }}
            className="min-w-7 rounded-md bg-[oklch(0.55_0.2_25)] px-2 py-0.5 text-center text-xs font-bold text-white shadow-md"
            aria-label={`Quantity ${row.quantity}, click to add`}
          >
            {row.quantity}
          </button>
        )}
        {needsCollection ? (
          <AddToCollectionPopover
            card={row.cards}
            deckQty={collectionTarget}
            owned={owned}
            trigger={
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10"
                aria-label={`Add ${row.cards.name} to collection`}
              >
                <Plus className="size-3" />
              </button>
            }
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInc();
            }}
            className="flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md ring-1 ring-foreground/10"
            aria-label="Increase"
          >
            <Plus className="size-3" />
          </button>
        )}
      </div>
      )}
    </div>
  );
}

function DeckListView({
  rows,
  ownedMap,
  onInc,
  onDec,
  onOpenDetails,
}: {
  rows: DeckCardWithCard[];
  ownedMap: Map<string, number>;
  onInc: (row: DeckCardWithCard) => void;
  onDec: (row: DeckCardWithCard) => void;
  onOpenDetails: (row: DeckCardWithCard) => void;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-1">
      {rows.map((row) => {
        const owned = ownedMap.get(row.card_id) ?? 0;
        const short = owned < row.quantity;
        const needsCollection = owned < row.quantity + 1;
        const collectionTarget = owned < row.quantity ? row.quantity : row.quantity + 1;
        return (
          <div
            key={row.id}
            className="flex items-center gap-3 rounded-md border bg-background px-2 py-1.5"
          >
            <button
              type="button"
              onClick={() => onOpenDetails(row)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              aria-label={`View ${row.cards.name} details`}
            >
              <div
                className={cn(
                  "relative size-10 shrink-0 overflow-hidden rounded",
                  short && "opacity-55 grayscale",
                )}
              >
                {row.cards.image_small ? (
                  <Image
                    src={row.cards.image_small}
                    alt=""
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{row.cards.name}</div>
                <div className="text-[10px] text-muted-foreground">
                  {row.cards.sets?.ptcgo_code || row.cards.set_id}{" "}
                  {row.cards.number}
                  {short ? ` · own ${owned}/${row.quantity}` : ""}
                </div>
              </div>
            </button>
            {short ? (
              <div className="flex items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => onDec(row)}
                  aria-label={
                    row.quantity === 1
                      ? `Remove ${row.cards.name} from deck`
                      : `Decrease ${row.cards.name}`
                  }
                >
                  <Minus className="size-3" />
                </Button>
                <span className="flex w-8 flex-col items-center gap-1">
                  <span className="text-sm leading-none font-semibold text-muted-foreground">
                    {row.quantity}
                  </span>
                  <CopyPips total={row.quantity} owned={owned} />
                </span>
                <AddToCollectionPopover
                  card={row.cards}
                  deckQty={collectionTarget}
                  owned={owned}
                  trigger={
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Add ${row.cards.name} to collection`}
                    >
                      <Plus className="size-3" />
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => onDec(row)}
                >
                  <Minus className="size-3" />
                </Button>
                <span className="w-5 text-center text-sm font-semibold">
                  {row.quantity}
                </span>
                {needsCollection ? (
                  <AddToCollectionPopover
                    card={row.cards}
                    deckQty={collectionTarget}
                    owned={owned}
                    trigger={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Add ${row.cards.name} to collection`}
                      >
                        <Plus className="size-3" />
                      </Button>
                    }
                  />
                ) : (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => onInc(row)}
                  >
                    <Plus className="size-3" />
                  </Button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
