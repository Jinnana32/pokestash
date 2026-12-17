"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  Eye,
  ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Minus,
  MoreHorizontal,
  PanelRight,
  PanelRightClose,
  Pencil,
  Plus,
  Search,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";

import { CoverPickerDialog } from "@/components/binders/cover-picker-dialog";
import { CardFilterSheet } from "@/components/cards/card-filter-sheet";
import { AddMissingCopiesDialog } from "@/components/deck-builder/add-missing-copies-dialog";
import {
  AddToCollectionPopover,
  CopyPips,
} from "@/components/deck-builder/add-to-collection-popover";
import { CardDetailsDialog } from "@/components/deck-builder/card-details-dialog";
import { UnownedAddDialog } from "@/components/deck-builder/unowned-add-dialog";
import { DeckCover } from "@/components/deck-builder/deck-cover";
import { TournamentListDialog } from "@/components/deck-builder/tournament-list-dialog";
import { ViewDeckDialog } from "@/components/deck-builder/view-deck-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCardSearch,
  type OwnershipFilter,
} from "@/hooks/use-card-search";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useAddMissingToCollection,
  useAddToCollection,
  useOwnedQuantityMap,
} from "@/hooks/use-collection";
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
  type MissingCard,
} from "@/lib/decks/export";
import type {
  CardWithSet,
  CollectionLocation,
  DeckCardWithCard,
  DeckFormat,
} from "@/lib/types/database";
import { cn } from "@/lib/utils";

const DECK_SEARCH_VISIBLE_KEY = "pokestash:deck-search-visible";

function OwnershipToggle({
  value,
  onChange,
  className,
  labelFor,
}: {
  value: OwnershipFilter;
  onChange: (value: OwnershipFilter) => void;
  className?: string;
  labelFor?: (id: OwnershipFilter) => string;
}) {
  const options: { id: OwnershipFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "owned", label: "Owned" },
    { id: "unowned", label: "Unowned" },
  ];
  return (
    <div
      className={cn(
        "inline-flex rounded-lg border bg-background p-0.5 text-xs",
        className,
      )}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            "rounded-md px-2.5 py-1.5 font-medium transition-colors",
            value === opt.id
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {labelFor ? labelFor(opt.id) : opt.label}
        </button>
      ))}
    </div>
  );
}

function DeckViewToggle({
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
        "inline-flex rounded-lg border bg-background p-0.5",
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

function CatalogDeckPickCard({
  card,
  owned,
  quantity,
  maxCopies,
  onAdd,
}: {
  card: CardWithSet;
  owned: number;
  quantity: number;
  maxCopies: number;
  onAdd: () => boolean;
}) {
  const [pulse, setPulse] = useState(0);
  const atMax = quantity >= maxCopies;
  const inDeck = quantity > 0;
  const unowned = owned === 0;

  function handleClick() {
    if (atMax) {
      toast.error(`Max ${maxCopies} copies of ${card.name}`);
      return;
    }
    const wasNew = quantity === 0;
    if (!onAdd()) return;
    setPulse((n) => n + 1);
    if (wasNew) {
      toast.success(`Added ${card.name}`, { duration: 1600 });
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "group relative overflow-hidden rounded-lg border bg-background text-left shadow-sm transition-[transform,box-shadow,border-color,filter] active:scale-[0.97]",
        inDeck
          ? "border-primary/50 ring-2 ring-primary/35"
          : "border-border hover:border-primary/45",
        unowned && !inDeck && "opacity-55 grayscale",
        unowned && inDeck && "opacity-95 grayscale-[35%]",
        atMax && "ring-muted-foreground/25",
      )}
      aria-label={
        inDeck
          ? `${card.name} in deck, ${quantity} of ${maxCopies}. Tap to add another.`
          : `Add ${card.name} to deck`
      }
    >
      <div className="relative aspect-[245/342] bg-muted/30">
        {card.image_small ? (
          <Image
            src={card.image_small}
            alt=""
            fill
            sizes="120px"
            className="object-cover"
            unoptimized
          />
        ) : null}
        {inDeck ? (
          <span
            key={pulse}
            className="absolute bottom-2 left-1/2 flex -translate-x-1/2 animate-in items-center justify-center zoom-in-95 duration-200"
          >
            <span className="min-w-8 rounded-md bg-[oklch(0.55_0.2_25)] px-2.5 py-1 text-center text-xs font-bold text-white shadow-md ring-2 ring-white/80">
              {quantity}
              <span className="sr-only">
                {" "}
                of {maxCopies} in deck
              </span>
            </span>
          </span>
        ) : (
          <span className="absolute inset-x-0 bottom-3 flex justify-center">
            <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground shadow-md">
              + Add
            </span>
          </span>
        )}
        {atMax ? (
          <span className="absolute top-1.5 right-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-muted-foreground uppercase shadow-sm">
            Max
          </span>
        ) : null}
      </div>
      <div className="line-clamp-1 px-1.5 py-1.5 text-[10px] font-medium">{card.name}</div>
    </button>
  );
}

function CatalogSearchField({
  value,
  onChange,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cn("relative min-w-0 flex-1", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        className="h-10 rounded-xl pl-9"
        placeholder="Search cards…"
        value={value}
        onValueChange={onChange}
        autoFocus={autoFocus}
      />
    </div>
  );
}

function DeckSearchPanel({
  q,
  setQ,
  filters,
  setFilters,
  searchOwnership,
  setSearchOwnership,
  sets,
  debouncedQ,
  filtersOn,
  filterCount,
  isFetching,
  catalog,
  deckQtyByCard,
  ownedMap,
  missing,
  onAddMissing,
  onAddCard,
  showSearchChrome = true,
  headerActions,
  searchAutoFocus,
  nativeScroll,
}: {
  q: string;
  setQ: (value: string) => void;
  filters: CardFilters;
  setFilters: (value: CardFilters) => void;
  searchOwnership: OwnershipFilter;
  setSearchOwnership: (value: OwnershipFilter) => void;
  sets: ReturnType<typeof useSets>["data"];
  debouncedQ: string;
  filtersOn: boolean;
  filterCount: number;
  isFetching: boolean;
  catalog: CardWithSet[] | undefined;
  deckQtyByCard: Map<string, number>;
  ownedMap: Map<string, number> | undefined;
  missing: MissingCard[];
  onAddMissing?: () => void;
  onAddCard: (card: CardWithSet) => boolean;
  showSearchChrome?: boolean;
  headerActions?: ReactNode;
  searchAutoFocus?: boolean;
  nativeScroll?: boolean;
}) {
  const catalogResults = (
    <div className="p-3">
      {isFetching && !catalog?.length ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Searching…
        </div>
      ) : catalog && catalog.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {catalog.map((card) => {
            const owned = ownedMap?.get(card.id) ?? 0;
            const quantity = deckQtyByCard.get(card.id) ?? 0;
            return (
              <CatalogDeckPickCard
                key={card.id}
                card={card}
                owned={owned}
                quantity={quantity}
                maxCopies={maxCopiesForCard(card)}
                onAdd={() => onAddCard(card)}
              />
            );
          })}
        </div>
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">
          Type a name or apply filters to search TCGdex.
        </p>
      )}
    </div>
  );

  return (
    <Tabs defaultValue="search" className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="shrink-0 border-b px-3 pt-2 pb-2">
        <div className="flex items-center gap-2">
          <TabsList className="grid min-w-0 flex-1 grid-cols-2">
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
          {headerActions ? (
            <div className="flex shrink-0 items-center gap-1">{headerActions}</div>
          ) : null}
        </div>
      </div>

      <TabsContent
        value="search"
        className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden data-[hidden]:hidden"
      >
        {showSearchChrome ? (
          <div className="shrink-0 space-y-2 border-b p-3">
            <CatalogSearchField
              value={q}
              onChange={setQ}
              autoFocus={searchAutoFocus}
            />
            <OwnershipToggle
              value={searchOwnership}
              onChange={setSearchOwnership}
              className="w-full [&>button]:flex-1"
            />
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
        ) : filtersOn || debouncedQ.trim().length >= 2 ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
            {isFetching ? (
              <span>Searching…</span>
            ) : (
              <span>{catalog?.length ?? 0} cards found</span>
            )}
            {filtersOn ? (
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => setFilters(EMPTY_CARD_FILTERS)}
              >
                Clear filters ({filterCount})
              </button>
            ) : null}
          </div>
        ) : null}

        {nativeScroll ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {catalogResults}
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1">{catalogResults}</ScrollArea>
        )}
      </TabsContent>

      <TabsContent value="missing" className="mt-0 min-h-0 flex-1 overflow-auto p-3">
        {missing.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            You own everything in this deck.
          </p>
        ) : (
          <div className="space-y-3">
            {onAddMissing ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={onAddMissing}
              >
                <Layers className="size-3.5" />
                Add all missing to collection
              </Button>
            ) : null}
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
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}

export function DeckBuilder({ deckId }: { deckId: string }) {
  const { data: deck, isLoading: deckLoading } = useDeck(deckId);
  const { data: deckCards, isLoading: cardsLoading } = useDeckCards(deckId);
  const { data: ownedMap } = useOwnedQuantityMap();
  const { data: sets } = useSets();
  const updateDeck = useUpdateDeck(deckId);
  const setQty = useSetDeckCardQuantity(deckId);
  const addToCollection = useAddToCollection();
  const addMissingToCollection = useAddMissingToCollection();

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
  const [searchVisible, setSearchVisible] = useState(true);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [nameEditing, setNameEditing] = useState(false);
  const [detailsCard, setDetailsCard] = useState<CardWithSet | null>(null);
  const [pendingUnowned, setPendingUnowned] = useState<CardWithSet | null>(null);
  const [missingOpen, setMissingOpen] = useState(false);

  useEffect(() => {
    if (deck?.name) setDeckName(deck.name);
  }, [deck?.name]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DECK_SEARCH_VISIBLE_KEY) === "0") {
        setSearchVisible(false);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  function persistSearchVisible(next: boolean) {
    setSearchVisible(next);
    if (!next) setMobileSearchOpen(false);
    try {
      window.localStorage.setItem(DECK_SEARCH_VISIBLE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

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
  const missingCopyCount = useMemo(
    () => missing.reduce((sum, item) => sum + item.needed, 0),
    [missing],
  );

  function openAddMissing() {
    if (!missing.length) {
      toast.success("You already own every card in this list");
      return;
    }
    window.setTimeout(() => setMissingOpen(true), 0);
  }

  function addAllMissing(location: CollectionLocation) {
    addMissingToCollection.mutate(
      {
        items: missing.map((item) => ({
          cardId: item.cardId,
          quantity: item.needed,
        })),
        location,
      },
      { onSuccess: () => setMissingOpen(false) },
    );
  }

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

  function bump(
    cardId: string,
    delta: number,
    card: CardWithSet,
    ensureCard = false,
    allowUnowned = false,
  ): boolean {
    const current = deckQtyByCard.get(cardId) ?? 0;
    const next = current + delta;
    if (next > 0) {
      const max = maxCopiesForCard(card);
      if (next > max) {
        toast.error(`Max ${max} copies of ${card.name}`);
        return false;
      }
      const owned = ownedMap?.get(cardId) ?? 0;
      if (!draftMode && !allowUnowned && next > owned) {
        toast.error("Not enough copies in your collection");
        return false;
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
    return true;
  }

  function requestAddCard(card: CardWithSet): boolean {
    const current = deckQtyByCard.get(card.id) ?? 0;
    const owned = ownedMap?.get(card.id) ?? 0;
    if (current >= maxCopiesForCard(card)) {
      toast.error(`Max ${maxCopiesForCard(card)} copies of ${card.name}`);
      return false;
    }
    if (ownedMap && owned <= current) {
      setDetailsCard(null);
      setPendingUnowned(card);
      return false;
    }
    return bump(card.id, 1, card, true);
  }

  function addPendingToList() {
    if (!pendingUnowned) return;
    const added = bump(pendingUnowned.id, 1, pendingUnowned, true, true);
    if (added) toast.success(`Added ${pendingUnowned.name} to the list`);
    setPendingUnowned(null);
  }

  function addPendingToCollection(location: CollectionLocation) {
    if (!pendingUnowned) return;
    const card = pendingUnowned;
    addToCollection.mutate(
      { cardId: card.id, quantity: 1, location, quiet: true },
      {
        onSuccess: () => {
          bump(card.id, 1, card, true, true);
          toast.success(`Added ${card.name} to your ${location} and the list`);
          setPendingUnowned(null);
        },
      },
    );
  }

  function copyList() {
    const text = exportDecklistText(deckCards ?? []);
    void navigator.clipboard.writeText(text);
    toast.success("Decklist copied");
  }

  function saveDeckName() {
    const next = deckName.trim();
    setNameEditing(false);
    if (deck && next && next !== deck.name) updateDeck.mutate({ name: next });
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
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/decks">Back to decks</Link>}
        />
      </div>
    );
  }

  const deckComplete = counts.total === 60;

  const moreMenu = (
    <DropdownMenuContent align="end" className="w-56">
      <DropdownMenuItem
        onClick={() => {
          window.setTimeout(() => setNameEditing(true), 0);
        }}
      >
        <Pencil className="size-4" />
        Rename
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => setViewOpen(true)}>
        <Eye className="size-4" />
        View deck
      </DropdownMenuItem>
      <DropdownMenuItem onClick={copyList}>
        <ClipboardCopy className="size-4" />
        Export list
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => setCoverOpen(true)}>
        <ImageIcon className="size-4" />
        Change cover
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={!missing.length}
        onClick={openAddMissing}
      >
        <Layers className="size-4" />
        Add missing copies
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => setDraftMode((d) => !d)}
        className="justify-between gap-4"
      >
        <span>Draft mode</span>
        <Checkbox checked={draftMode} />
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => persistSearchVisible(!searchVisible)}
        className="justify-between gap-4"
      >
        <span>Card search</span>
        <Checkbox checked={searchVisible} />
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Format
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={deck.format}
          onValueChange={(v) => {
            if (!v) return;
            updateDeck.mutate({ format: v as DeckFormat });
          }}
        >
          <DropdownMenuRadioItem value="standard">Standard</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="expanded">Expanded</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="shrink-0 border-b bg-card">
        {/* Title row */}
        <div className="flex items-center gap-2 px-3 py-2.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            nativeButton={false}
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
              className="h-10 w-[29px] rounded-[4px]"
              sizes="36px"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
              <ImageIcon className="size-3.5" />
            </span>
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {nameEditing ? (
              <Input
                className="h-9 min-w-0 flex-1 font-semibold"
                value={deckName}
                autoFocus
                enterKeyHint="done"
                onValueChange={setDeckName}
                onBlur={saveDeckName}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveDeckName();
                  if (e.key === "Escape") {
                    setDeckName(deck.name);
                    setNameEditing(false);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-0.5 text-left hover:bg-muted/70"
                onClick={() => setNameEditing(true)}
                aria-label="Rename deck"
              >
                <h1 className="min-w-0 truncate text-base font-semibold tracking-tight">
                  {deckName || deck.name}
                </h1>
                <Pencil className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            <Button
              size="sm"
              className="px-3"
              nativeButton={false}
              render={<Link href={`/decks/${deck.id}/play`} />}
            >
              Test hands
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="More options"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              />
              {moreMenu}
            </DropdownMenu>
          </div>

          <div className="ml-auto hidden items-center gap-2 lg:flex">
            <Button
              size="sm"
              className="px-4"
              nativeButton={false}
              render={<Link href={`/decks/${deck.id}/play`} />}
            >
              Test hands
            </Button>
            <Button variant="outline" size="sm" onClick={copyList}>
              <ClipboardCopy className="size-3.5" />
              Export
            </Button>
            <Button variant="outline" size="sm" onClick={() => setViewOpen(true)}>
              <Eye className="size-3.5" />
              View
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={searchVisible ? "Hide card search" : "Show card search"}
              aria-pressed={searchVisible}
              title={searchVisible ? "Hide card search" : "Show card search"}
              onClick={() => persistSearchVisible(!searchVisible)}
            >
              {searchVisible ? (
                <PanelRightClose className="size-4" />
              ) : (
                <PanelRight className="size-4" />
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="icon-sm" aria-label="More options">
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              />
              {moreMenu}
            </DropdownMenu>
          </div>
        </div>

        {/* Desktop: deck stats */}
        <div className="hidden flex-wrap items-center gap-x-3 gap-y-2 border-t px-3 py-2 text-sm lg:flex">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 tabular-nums",
              deckComplete ? "text-foreground" : "text-amber-800",
            )}
          >
            {deckComplete ? (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            ) : null}
            <span className="font-semibold">{counts.total}</span>
            <span className="text-muted-foreground">/60 cards</span>
          </span>
          <span className="hidden items-center gap-2 text-muted-foreground md:inline-flex">
            <span className="h-4 w-px bg-border" aria-hidden />
            {counts.pokemon} Pokémon · {counts.trainer} Trainer ·{" "}
            {counts.energy} Energy
          </span>
          {missing.length > 0 ? (
            <Badge variant="destructive">{missing.length} missing</Badge>
          ) : null}
        </div>

        {/* Deck filters (mobile) */}
        <div className="flex items-center justify-between gap-2 border-t px-3 py-2 lg:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <OwnershipToggle
              value={deckOwnership}
              onChange={setDeckOwnership}
              className="min-w-0 shrink"
              labelFor={(id) =>
                id === "all" ? `All (${counts.total})` : id === "owned" ? "Owned" : "Unowned"
              }
            />
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 text-xs tabular-nums whitespace-nowrap",
                deckComplete ? "text-foreground" : "text-amber-800",
              )}
            >
              {deckComplete ? (
                <CheckCircle2 className="size-3.5 text-emerald-600" />
              ) : null}
              <span className="font-semibold">{counts.total}</span>
              <span className="text-muted-foreground">/60 cards</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <CardFilterSheet
              value={filters}
              onApply={setFilters}
              sets={sets}
              trigger="icon"
            />
            <DeckViewToggle value={deckView} onChange={setDeckView} />
          </div>
        </div>

        {/* Deck filters (desktop) */}
        <div className="hidden items-center justify-between gap-2 border-t px-3 py-2 lg:flex">
          <OwnershipToggle
            value={deckOwnership}
            onChange={setDeckOwnership}
            labelFor={(id) =>
              id === "all" ? `All (${counts.total})` : id === "owned" ? "Owned" : "Unowned"
            }
          />
          {searchVisible ? null : (
            <DeckViewToggle value={deckView} onChange={setDeckView} />
          )}
        </div>
      </header>

      {/* Limitless-style split: deck left, search right */}
      <div
        className={cn(
          "grid min-h-0 flex-1",
          searchVisible && "lg:grid-cols-[minmax(0,1fr)_380px]",
        )}
      >
        {/* LEFT: deck workspace */}
        <section className="min-h-0 overflow-hidden bg-card/40 lg:border-r">
          <ScrollArea className="h-full">
            <div className="p-4">
              {!counts.total ? (
                <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium">Empty deck</p>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    {searchVisible
                      ? "Tap the search button to find cards. Tap the quantity badge to bump copies."
                      : "Turn on Card search from More options to add cards."}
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

        {/* RIGHT: search sidebar (desktop) */}
        {searchVisible ? (
          <aside className="hidden min-h-0 flex-col bg-card lg:flex">
            <DeckSearchPanel
              q={q}
              setQ={setQ}
              filters={filters}
              setFilters={setFilters}
              searchOwnership={searchOwnership}
              setSearchOwnership={setSearchOwnership}
              sets={sets}
              debouncedQ={debouncedQ}
              filtersOn={filtersOn}
              filterCount={filterCount}
              isFetching={isFetching}
              catalog={catalog}
              deckQtyByCard={deckQtyByCard}
              ownedMap={ownedMap}
              missing={missing}
              onAddMissing={openAddMissing}
              onAddCard={requestAddCard}
              headerActions={
                <>
                  <CardFilterSheet value={filters} onApply={setFilters} sets={sets} />
                  <DeckViewToggle value={deckView} onChange={setDeckView} />
                </>
              }
            />
          </aside>
        ) : null}
      </div>

      {searchVisible && !mobileSearchOpen ? (
        <Button
          type="button"
          size="icon-lg"
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg lg:hidden"
          aria-label="Search cards to add"
          onClick={() => setMobileSearchOpen(true)}
        >
          <Search className="size-6" />
        </Button>
      ) : null}

      <Sheet open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}>
        <SheetContent
          side="bottom"
          className="inset-x-0 top-0 flex h-dvh max-h-dvh flex-col gap-0 rounded-none border-0 bg-background p-0 data-[side=bottom]:!h-dvh"
        >
          <SheetHeader className="shrink-0 border-b px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-left">
            <SheetTitle>Add cards</SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
            <DeckSearchPanel
              q={q}
              setQ={setQ}
              filters={filters}
              setFilters={setFilters}
              searchOwnership={searchOwnership}
              setSearchOwnership={setSearchOwnership}
              sets={sets}
              debouncedQ={debouncedQ}
              filtersOn={filtersOn}
              filterCount={filterCount}
              isFetching={isFetching}
              catalog={catalog}
              deckQtyByCard={deckQtyByCard}
              ownedMap={ownedMap}
              missing={missing}
              onAddMissing={openAddMissing}
              onAddCard={requestAddCard}
              searchAutoFocus
              nativeScroll
            />
          </div>
        </SheetContent>
      </Sheet>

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
        onAddToDeck={requestAddCard}
        onOpenChange={(open) => {
          if (!open) setDetailsCard(null);
        }}
      />
      <UnownedAddDialog
        card={pendingUnowned}
        owned={pendingUnowned ? (ownedMap?.get(pendingUnowned.id) ?? 0) : 0}
        pending={addToCollection.isPending}
        onOpenChange={(open) => {
          if (!open) setPendingUnowned(null);
        }}
        onListOnly={addPendingToList}
        onAddToCollection={addPendingToCollection}
      />
      <AddMissingCopiesDialog
        open={missingOpen}
        onOpenChange={setMissingOpen}
        cardCount={missing.length}
        copyCount={missingCopyCount}
        pending={addMissingToCollection.isPending}
        onConfirm={addAllMissing}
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
