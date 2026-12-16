"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  ChevronDown,
  Layers,
  Loader2,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";

import { EnergyCost } from "@/components/cards/energy-icon";
import {
  AddToCollectionPopover,
  readSavedLocation,
} from "@/components/deck-builder/add-to-collection-popover";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCardDetails } from "@/hooks/use-card-details";
import {
  useAddToCollection,
  useCollection,
  useDeleteCollectionItem,
  useOwnedQuantityMap,
  useUpsertCollectionItem,
} from "@/hooks/use-collection";
import type {
  CardDetails,
  CardPrintPrice,
  JapanesePrint,
} from "@/lib/cards/details";
import { CollectionLocationBadge } from "@/components/collection/collection-location-badge";
import type { CardWithSet, CollectionItemWithCard } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const PRINT_PREVIEW = 5;

export type CardDetailsEntry = "deck" | "search" | "collection" | "collection-item" | "playtest";

type PrintRow = {
  id: string;
  name: string;
  setName: string;
  number: string;
  rarity: string | null;
  imageSmall: string | null;
  usd: number | null;
  eur: number | null;
  selectable: boolean;
};

function formatStage(stage: string | null, suffix: string | null) {
  const pretty = stage?.replace("Stage2", "Stage 2").replace("Stage1", "Stage 1");
  return [pretty, suffix].filter(Boolean).join(" · ") || null;
}

function money(value: number | null, currency: "USD" | "EUR") {
  if (value == null) return "—";
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
}

function setIdFromCardId(cardId: string) {
  return cardId.replace(/-[^-]+$/, "");
}

function cardFromDetails(base: CardWithSet, details: CardDetails): CardWithSet {
  if (details.id === base.id) return base;
  const setId = setIdFromCardId(details.id);
  return {
    ...base,
    id: details.id,
    set_id: setId,
    name: details.name,
    number: details.number,
    rarity: details.rarity,
    image_small: details.prints.find((print) => print.id === details.id)?.imageSmall ?? details.imageLarge,
    image_large: details.imageLarge,
    hp: details.hp,
    evolves_from: details.evolveFrom,
    artist: details.illustrator,
    regulation_mark: details.regulationMark,
    sets: {
      id: setId,
      name: details.setName,
      series: base.sets?.series ?? null,
      symbol_url: base.sets?.symbol_url ?? null,
      ptcgo_code: details.setCode,
    },
  };
}

function DetailsBody({ details }: { details: CardDetails }) {
  const pokemon = details.category.toLowerCase().startsWith("pok");
  const retreatCost =
    details.retreat && details.retreat > 0
      ? Array.from({ length: details.retreat }, () => "Colorless")
      : [];

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold">Card details</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {[
            pokemon ? "Pokémon" : details.category,
            formatStage(details.stage, details.suffix),
            details.trainerType,
            details.evolveFrom ? `Evolves from ${details.evolveFrom}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      {details.abilities.map((ability) => (
        <div key={ability.name}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground uppercase">
              {ability.type}
            </span>
            <span className="text-sm font-semibold">{ability.name}</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{ability.effect}</p>
        </div>
      ))}

      {details.attacks.map((attack) => (
        <div key={attack.name}>
          <div className="flex items-center gap-2">
            <EnergyCost cost={attack.cost} size="md" />
            <span className="min-w-0 flex-1 text-sm font-semibold">{attack.name}</span>
            {attack.damage ? (
              <span className="text-sm font-semibold tabular-nums">{attack.damage}</span>
            ) : null}
          </div>
          {attack.effect ? (
            <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{attack.effect}</p>
          ) : null}
        </div>
      ))}

      {details.effect ? <p className="text-sm leading-relaxed">{details.effect}</p> : null}
      {details.description ? (
        <p className="text-sm leading-relaxed text-muted-foreground italic">{details.description}</p>
      ) : null}

      {pokemon ? (
        <div className="grid grid-cols-3 gap-3 border-y py-3 text-sm">
          <div>
            <div className="text-[11px] text-muted-foreground">Weakness</div>
            <div className="mt-1 flex items-center gap-1.5">
              {details.weaknesses.length ? (
                details.weaknesses.map((row) => (
                  <span key={row.type} className="inline-flex items-center gap-1">
                    <EnergyCost cost={[row.type]} />
                    <span className="font-medium">{row.value}</span>
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">none</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Resistance</div>
            <div className="mt-1 flex items-center gap-1.5">
              {details.resistances.length ? (
                details.resistances.map((row) => (
                  <span key={row.type} className="inline-flex items-center gap-1">
                    <EnergyCost cost={[row.type]} />
                    <span className="font-medium">{row.value}</span>
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">none</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Retreat</div>
            <div className="mt-1">
              {retreatCost.length ? <EnergyCost cost={retreatCost} /> : <span>0</span>}
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-2 text-sm">
        {details.illustrator ? (
          <p className="text-muted-foreground">
            Illustrated by <span className="font-medium text-foreground">{details.illustrator}</span>
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {details.regulationMark ? (
            <span className="text-xs text-muted-foreground">
              Regulation mark{" "}
              <span className="font-semibold text-foreground">{details.regulationMark}</span>
            </span>
          ) : null}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
              details.legal.standard
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            Standard
          </span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
              details.legal.expanded
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            Expanded
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {details.setName} · {details.setCode} {details.number}
          {details.rarity ? ` · ${details.rarity}` : ""}
        </p>
      </div>
    </div>
  );
}

function PrintsPanel({
  details,
  activeId,
  onSelectPrint,
}: {
  details: CardDetails;
  activeId: string;
  onSelectPrint: (id: string) => void;
}) {
  const [tab, setTab] = useState<"en" | "ja">("en");
  const [showAll, setShowAll] = useState(false);

  const englishRows: PrintRow[] = details.prints.map((print: CardPrintPrice) => ({
    ...print,
    selectable: true,
  }));
  const japaneseRows: PrintRow[] = details.japanesePrints.map((print: JapanesePrint) => ({
    ...print,
    selectable: false,
  }));
  const rows = tab === "en" ? englishRows : japaneseRows;
  const visible = showAll ? rows : rows.slice(0, PRINT_PREVIEW);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Printings</h3>
        <span className="text-[11px] text-muted-foreground tabular-nums">{rows.length}</span>
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === "en" || value === "ja") {
            setTab(value);
            setShowAll(false);
          }
        }}
      >
        <TabsList className="grid h-8 w-full grid-cols-2">
          <TabsTrigger value="en">English</TabsTrigger>
          <TabsTrigger value="ja">Japanese</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-3">
          {rows.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {tab === "en" ? "No English printings found." : "No Japanese printings found."}
            </p>
          ) : (
            <ul className="divide-y">
              {visible.map((print) => {
                const active = print.id === activeId;
                const content = (
                  <>
                    <span className="relative h-10 w-7 shrink-0 overflow-hidden rounded-[3px] bg-muted">
                      {print.imageSmall ? (
                        <Image
                          src={print.imageSmall}
                          alt=""
                          fill
                          sizes="28px"
                          className="object-cover"
                          unoptimized
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">
                        {print.setName} #{print.number}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {print.rarity ?? print.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[11px] tabular-nums">
                      {print.usd != null ? (
                        <span className="block font-medium">{money(print.usd, "USD")}</span>
                      ) : null}
                      {print.eur != null ? (
                        <span className={print.usd == null ? "block font-medium" : "text-muted-foreground"}>
                          {money(print.eur, "EUR")}
                        </span>
                      ) : print.usd == null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : null}
                    </span>
                  </>
                );
                return (
                  <li key={print.id}>
                    {print.selectable ? (
                      <button
                        type="button"
                        onClick={() => onSelectPrint(print.id)}
                        className={cn(
                          "flex w-full items-center gap-2 py-2 text-left transition hover:bg-muted/50",
                          active && "bg-primary/5",
                        )}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 py-2">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {rows.length > PRINT_PREVIEW ? (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-2 w-full rounded-lg bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground transition hover:bg-secondary/80"
            >
              {showAll
                ? "Show fewer printings"
                : `View all ${tab === "en" ? "English" : "Japanese"} printings (${rows.length})`}
            </button>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CollectionAddButton({ cardId }: { cardId: string }) {
  const add = useAddToCollection();
  return (
    <Button
      variant="secondary"
      className="h-auto min-w-[4.5rem] flex-col gap-1 px-2 py-2"
      disabled={add.isPending}
      onClick={() => add.mutate({ cardId, quantity: 1, location: readSavedLocation() })}
    >
      {add.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
      <span className="text-[10px] leading-tight">Add to collection</span>
    </Button>
  );
}

function CollectionQuantityEditor({
  items,
  cardId,
  focusItem,
  onEmpty,
}: {
  items: CollectionItemWithCard[];
  cardId: string;
  focusItem?: CollectionItemWithCard | null;
  onEmpty?: () => void;
}) {
  const upsert = useUpsertCollectionItem();
  const remove = useDeleteCollectionItem();
  const add = useAddToCollection();
  const total = items.reduce((sum, item) => sum + item.quantity, 0);
  const primary =
    focusItem && items.some((item) => item.id === focusItem.id)
      ? items.find((item) => item.id === focusItem.id)!
      : items[0];

  if (!primary) {
    return (
      <Button
        variant="secondary"
        className="h-auto min-w-[4.5rem] flex-col gap-1 px-2 py-2"
        disabled={add.isPending}
        onClick={() =>
          add.mutate({ cardId, quantity: 1, location: readSavedLocation() })
        }
      >
        {add.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        <span className="text-[10px] leading-tight">Add to collection</span>
      </Button>
    );
  }

  const rowQty = primary.quantity;

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <CollectionLocationBadge location={primary.location} className="text-[10px]" />
        <span>
          {total !== rowQty ? `${total} total owned` : "In your collection"}
        </span>
      </div>
      <div className="flex items-center gap-1 rounded-xl bg-muted p-1">
        <Button
          size="icon"
          variant="ghost"
          className="size-11 sm:size-8"
          aria-label="Decrease quantity"
          disabled={upsert.isPending || remove.isPending}
          onClick={() => {
            const next = rowQty - 1;
            if (next <= 0) {
              remove.mutate(primary.id, { onSuccess: () => onEmpty?.() });
            } else {
              upsert.mutate({
                cardId,
                quantity: next,
                location: primary.location,
                notes: primary.notes ?? undefined,
              });
            }
          }}
        >
          <Minus className="size-4 sm:size-3.5" />
        </Button>
        <span className="min-w-12 text-center text-xl font-semibold tabular-nums sm:text-lg">
          {rowQty}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="size-11 sm:size-8"
          aria-label="Increase quantity"
          disabled={upsert.isPending}
          onClick={() =>
            upsert.mutate({
              cardId,
              quantity: rowQty + 1,
              location: primary.location,
              notes: primary.notes ?? undefined,
            })
          }
        >
          <Plus className="size-4 sm:size-3.5" />
        </Button>
      </div>
      <Button
        variant="destructive"
        size="sm"
        className="h-10 px-4 sm:h-8"
        disabled={remove.isPending}
        onClick={() => {
          if (focusItem) {
            remove.mutate(primary.id, { onSuccess: () => onEmpty?.() });
            return;
          }
          for (const item of items) remove.mutate(item.id);
          onEmpty?.();
        }}
      >
        <Trash2 className="size-3.5" />
        {focusItem ? "Remove stack" : "Remove all"}
      </Button>
    </div>
  );
}

function ModalActions({
  entry,
  card,
  owned,
  needsCollection,
  collectionTarget,
  onAddToDeck,
  collectionItem,
  onCollectionEmpty,
}: {
  entry: CardDetailsEntry;
  card: CardWithSet;
  owned: number;
  needsCollection: boolean;
  collectionTarget: number;
  onAddToDeck?: () => void;
  collectionItem?: CollectionItemWithCard | null;
  onCollectionEmpty?: () => void;
}) {
  if (entry === "playtest") return null;

  if (entry === "deck") {
    const addButton = (
      <Button
        variant="secondary"
        className="h-auto min-w-[4.5rem] flex-col gap-1 px-2 py-2"
        onClick={needsCollection ? undefined : onAddToDeck}
      >
        <Layers className="size-4" />
        <span className="text-[10px] leading-tight">Add to deck</span>
      </Button>
    );
    return (
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {needsCollection ? (
          <AddToCollectionPopover
            card={card}
            deckQty={collectionTarget}
            owned={owned}
            trigger={addButton}
          />
        ) : (
          addButton
        )}
      </div>
    );
  }

  return (
    <CollectionModalActions
      entry={entry}
      card={card}
      owned={owned}
      collectionItem={collectionItem}
      onCollectionEmpty={onCollectionEmpty}
    />
  );
}

function CollectionModalActions({
  entry,
  card,
  owned,
  collectionItem,
  onCollectionEmpty,
}: {
  entry: CardDetailsEntry;
  card: CardWithSet;
  owned: number;
  collectionItem?: CollectionItemWithCard | null;
  onCollectionEmpty?: () => void;
}) {
  const { data: items } = useCollection();
  const cardItems = useMemo(
    () => (items ?? []).filter((item) => item.card_id === card.id),
    [items, card.id],
  );

  if (entry === "collection-item") {
    return (
      <div className="mt-3 flex justify-center px-2">
        <CollectionQuantityEditor
          items={cardItems}
          cardId={card.id}
          focusItem={collectionItem}
          onEmpty={onCollectionEmpty}
        />
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap justify-center gap-2">
      {owned > 0 && entry === "collection" ? (
        <CollectionQuantityEditor items={cardItems} cardId={card.id} onEmpty={onCollectionEmpty} />
      ) : (
        <CollectionAddButton cardId={card.id} />
      )}
    </div>
  );
}

export function CardDetailsDialog({
  card,
  open,
  onOpenChange,
  entry = "deck",
  deckQuantities,
  onAddToDeck,
  collectionItem,
}: {
  card: CardWithSet | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: CardDetailsEntry;
  deckQuantities?: Map<string, number>;
  onAddToDeck?: (card: CardWithSet) => void;
  collectionItem?: CollectionItemWithCard | null;
}) {
  const [printId, setPrintId] = useState<string | null>(null);
  const [printsOpen, setPrintsOpen] = useState(false);
  const [seenKey, setSeenKey] = useState<string | null>(null);
  const viewKey = open ? (card?.id ?? null) : null;
  if (viewKey !== seenKey) {
    setSeenKey(viewKey);
    setPrintId(null);
    setPrintsOpen(false);
  }

  const activeId = open ? (printId ?? card?.id ?? null) : null;
  const details = useCardDetails(activeId);
  const { data: ownedMap } = useOwnedQuantityMap();
  const activeCard = card && details.data ? cardFromDetails(card, details.data) : card;
  const selectedPrint = details.data?.prints.find((print) => print.id === activeId);
  const image =
    (details.data?.id === activeId ? details.data.imageLarge : null) ??
    selectedPrint?.imageSmall ??
    card?.image_large ??
    card?.image_small;
  const owned = activeCard ? (ownedMap?.get(activeCard.id) ?? 0) : 0;
  const deckQty = activeCard ? (deckQuantities?.get(activeCard.id) ?? 0) : 0;
  const needsCollection = entry === "deck" && owned < deckQty + 1;
  const collectionTarget = owned < deckQty ? Math.max(deckQty, 1) : deckQty + 1;
  const title = details.data?.name ?? card?.name ?? "Card details";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b px-4 py-3 pr-12">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="truncate text-lg">{title}</DialogTitle>
              <DialogDescription className="mt-1">
                {details.data
                  ? `${details.data.setName} · #${details.data.number}`
                  : card
                    ? `${card.sets?.name ?? card.set_id} · #${card.number}`
                    : "Card details"}
                {details.data
                  ? ` · ${details.data.category.toLowerCase().startsWith("pok") ? "Pokémon" : details.data.category}${
                      formatStage(details.data.stage, details.data.suffix)
                        ? ` · ${formatStage(details.data.stage, details.data.suffix)}`
                        : ""
                    }`
                  : ""}
              </DialogDescription>
            </div>
            {details.data ? (
              <div className="hidden shrink-0 items-center gap-2 sm:flex">
                {details.data.types[0] ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-xs font-medium">
                    <EnergyCost cost={[details.data.types[0]]} />
                    {details.data.types.join("/")}
                  </span>
                ) : null}
                {details.data.hp ? (
                  <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold tabular-nums">
                    {details.data.hp} HP
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="grid gap-5 md:grid-cols-[minmax(0,250px)_minmax(0,1fr)] lg:grid-cols-[250px_minmax(0,1fr)_250px]">
            <div className="mx-auto w-full max-w-[260px] md:max-w-none">
              <div className="relative aspect-[245/342] overflow-hidden rounded-lg bg-muted shadow-md ring-1 ring-black/5">
                {image ? (
                  <Image
                    src={image}
                    alt={activeCard?.name ?? card?.name ?? ""}
                    fill
                    sizes="(max-width: 768px) 240px, 250px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-3 text-center text-sm">
                    {card?.name}
                  </div>
                )}
              </div>
              {activeCard ? (
                <ModalActions
                  entry={entry}
                  card={activeCard}
                  owned={owned}
                  needsCollection={needsCollection}
                  collectionTarget={collectionTarget}
                  onAddToDeck={
                    onAddToDeck && activeCard ? () => onAddToDeck(activeCard) : undefined
                  }
                  collectionItem={collectionItem}
                  onCollectionEmpty={() => onOpenChange(false)}
                />
              ) : null}
            </div>

            <div className="min-w-0">
              {details.isLoading ? (
                <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Loading card details…
                </div>
              ) : details.error ? (
                <p className="py-10 text-sm text-destructive">
                  {details.error instanceof Error
                    ? details.error.message
                    : "Couldn't load card details"}
                </p>
              ) : details.data ? (
                <DetailsBody details={details.data} />
              ) : (
                <p className="py-10 text-sm text-muted-foreground">Select a card to view details.</p>
              )}
            </div>

            <div className="min-w-0 md:col-span-2 lg:col-span-1">
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm font-medium lg:hidden"
                onClick={() => setPrintsOpen((value) => !value)}
                aria-expanded={printsOpen}
              >
                Printings
                <ChevronDown
                  className={cn("size-4 transition", printsOpen && "rotate-180")}
                />
              </button>
              <div className={cn("mt-3 lg:mt-0", !printsOpen && "hidden lg:block")}>
                {details.isLoading ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    Loading printings…
                  </div>
                ) : details.error ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    Printings are unavailable until card details load.
                  </p>
                ) : details.data && activeId ? (
                  <PrintsPanel
                    details={details.data}
                    activeId={activeId}
                    onSelectPrint={setPrintId}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
