"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Grid3x3, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  AddMissingCopiesField,
  readSavedLocation,
} from "@/components/deck-builder/add-to-collection-popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateDeckFromCards } from "@/hooks/use-deck-import";
import type { ImportCardPreview } from "@/lib/decks/import-types";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

import { DECK_SIZE, mergeDuplicates, reconstructDeck, type ReviewItem } from "../services/deckReconstructor";
import type { RecognizedCard } from "../types/deckRecognition";
import { CardMatchReview, CardSearchPicker } from "./CardMatchReview";

export type ReviewFilter = "all" | "matched" | "review" | "unmatched" | "quantity";

const FILTERS: { id: ReviewFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "matched", label: "Matched" },
  { id: "review", label: "Needs review" },
  { id: "unmatched", label: "Unmatched" },
  { id: "quantity", label: "Quantity review" },
];

/** Which bucket a row currently falls in, given the user's edits so far. */
export function filterOf(item: ReviewItem): Exclude<ReviewFilter, "all"> {
  if (!item.card) return "unmatched";
  if (item.quantity === null) return "quantity";
  if (item.reviewed || item.status === "matched" || item.status === "manual") return "matched";
  if (item.status === "quantity_review") return "quantity";
  return "review";
}

export function RecognitionResults({
  items,
  onItemsChange,
  recognized,
  suggestionsFor,
  imageSrc,
  imageWidth,
  imageHeight,
  notes,
  activeKey,
  onActiveKey,
  defaultFormat,
  defaultName,
  onRedrawGrid,
  onStartOver,
  onCreated,
}: {
  items: ReviewItem[];
  onItemsChange: (next: ReviewItem[] | ((prev: ReviewItem[]) => ReviewItem[])) => void;
  recognized: Map<number, RecognizedCard>;
  suggestionsFor: (cellIndex: number | null) => ImportCardPreview[];
  imageSrc: string | null;
  imageWidth: number;
  imageHeight: number;
  notes: string[];
  activeKey: string | null;
  onActiveKey: (key: string | null) => void;
  defaultFormat: DeckFormat;
  defaultName: string;
  onRedrawGrid: () => void;
  onStartOver: () => void;
  onCreated: (deckId: string) => void;
}) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [name, setName] = useState(defaultName);
  const [format, setFormat] = useState<DeckFormat>(defaultFormat);
  const [addToCollection, setAddToCollection] = useState(false);
  const [location, setLocation] = useState<CollectionLocation>(() =>
    typeof window === "undefined" ? "binder" : readSavedLocation(),
  );
  const create = useCreateDeckFromCards();

  const deck = useMemo(() => reconstructDeck(items, name, format), [items, name, format]);
  const counts = useMemo(() => {
    const c: Record<ReviewFilter, number> = { all: items.length, matched: 0, review: 0, unmatched: 0, quantity: 0 };
    for (const item of items) c[filterOf(item)]++;
    return c;
  }, [items]);
  const outstanding = counts.review + counts.unmatched + counts.quantity;
  const visible = filter === "all" ? items : items.filter((i) => filterOf(i) === filter);

  const issuesByKey = useMemo(() => {
    const map = new Map<string, string[]>();
    const add = (key: string, text: string) => map.set(key, [...(map.get(key) ?? []), text]);
    for (const issue of deck.issues) {
      if (issue.kind === "too_many_copies") {
        for (const key of issue.keys) add(key, `${issue.total} copies of ${issue.name} in total (max ${issue.max}).`);
      }
      if (issue.kind === "duplicate") {
        for (const key of issue.keys) add(key, "The same card is in another row.");
      }
    }
    return map;
  }, [deck.issues]);
  const duplicates = deck.issues.filter((i) => i.kind === "duplicate");
  const tooMany = deck.issues.filter((i) => i.kind === "too_many_copies");

  function update(key: string, patch: Partial<ReviewItem>) {
    onItemsChange((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function remove(key: string) {
    onItemsChange((prev) => prev.filter((i) => i.key !== key));
    if (activeKey === key) onActiveKey(null);
  }

  function addCard(card: ImportCardPreview) {
    const key = `manual-${Date.now()}`;
    onItemsChange((prev) => [
      ...prev,
      { key, cellIndex: null, card, quantity: null, status: "manual", reviewed: true },
    ]);
    setFilter("all");
    onActiveKey(key);
  }

  const blocked = outstanding > 0 || !deck.ready;

  function submit() {
    if (blocked) return;
    create.mutate(
      {
        name: name.trim() || "Imported deck",
        format,
        cards: deck.cards.map(({ cardId, quantity }) => ({ cardId, quantity })),
        addToCollection: addToCollection ? { location } : undefined,
      },
      {
        onSuccess: ({ deckId, addedToCollection, collectionError }) => {
          if (collectionError) {
            toast.warning("Deck created, but the collection couldn't be updated", { description: collectionError });
          } else if (addToCollection) {
            toast.success(
              addedToCollection
                ? `Deck created · ${addedToCollection} ${addedToCollection === 1 ? "copy" : "copies"} added to your ${location}`
                : "Deck created · you already own every card",
            );
          } else {
            toast.success("Deck created");
          }
          onCreated(deckId);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={name}
          onValueChange={setName}
          aria-label="Deck name"
          className="h-8 min-w-0 flex-1 font-semibold sm:max-w-xs"
        />
        <div className="inline-flex rounded-lg border p-0.5">
          {(["standard", "expanded"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFormat(value)}
              className={cn(
                "rounded-md px-2.5 py-0.5 text-xs font-medium capitalize transition",
                format === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <span
          className={cn(
            "ml-auto rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums",
            deck.totalCards === DECK_SIZE
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200"
              : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200",
          )}
          title="Cards with a known quantity"
        >
          {deck.totalCards}/{DECK_SIZE}
        </span>
      </div>

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter cards">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium transition",
              filter === f.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              f.id !== "all" && f.id !== "matched" && counts[f.id] > 0 && filter !== f.id && "border-amber-300 text-amber-800 dark:border-amber-500/50 dark:text-amber-300",
            )}
          >
            {f.label} <span className="tabular-nums opacity-80">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {outstanding === 0 && items.length ? (
        <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
          <CheckCircle2 className="size-3.5 shrink-0" />
          All cards reviewed.
          {deck.totalCards !== DECK_SIZE
            ? ` The deck has ${deck.totalCards} cards; you can still create it and finish it in the deck builder.`
            : null}
        </p>
      ) : outstanding > 0 ? (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          {outstanding} {outstanding === 1 ? "card needs" : "cards need"} your attention before the deck can be
          created. Confirm, replace or remove each one.
        </p>
      ) : null}

      {duplicates.map((d) =>
        d.kind === "duplicate" ? (
          <div key={d.cardId} className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs">
            <span className="flex-1">
              {d.name} appears in {d.keys.length} rows.
            </span>
            <Button size="xs" variant="outline" onClick={() => onItemsChange((prev) => mergeDuplicates(prev, d.cardId))}>
              Merge rows
            </Button>
          </div>
        ) : null,
      )}
      {tooMany.length ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Some cards exceed the 4-copy limit. You can still create the deck, but it won&apos;t be tournament legal.
        </p>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="text-[11px] text-muted-foreground">
          {note}
        </p>
      ))}

      <ul className="divide-y rounded-lg border bg-background lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {visible.length ? (
          visible.map((item) => (
            <CardMatchReview
              key={item.key}
              item={item}
              recognized={item.cellIndex !== null ? recognized.get(item.cellIndex) ?? null : null}
              suggestions={suggestionsFor(item.cellIndex)}
              imageSrc={imageSrc}
              imageWidth={imageWidth}
              imageHeight={imageHeight}
              issues={issuesByKey.get(item.key) ?? []}
              active={activeKey === item.key}
              onSelect={() => onActiveKey(item.key)}
              onChange={(patch) => update(item.key, patch)}
              onRemove={() => remove(item.key)}
            />
          ))
        ) : (
          <li className="px-3 py-8 text-center text-xs text-muted-foreground">No cards in this view.</li>
        )}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <CardSearchPicker
          title="Add a missing card"
          suggestions={[]}
          onChoose={addCard}
          trigger={
            <Button size="sm" variant="outline">
              <Plus className="size-3.5" />
              Add card
            </Button>
          }
        />
        <Button size="sm" variant="ghost" onClick={onRedrawGrid}>
          <Grid3x3 className="size-3.5" />
          Redraw grid
        </Button>
        <Button size="sm" variant="ghost" onClick={onStartOver}>
          <RotateCcw className="size-3.5" />
          Use another image
        </Button>
      </div>

      <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center">
        <AddMissingCopiesField
          checked={addToCollection}
          onCheckedChange={setAddToCollection}
          location={location}
          onLocationChange={setLocation}
        />
        <Button onClick={submit} disabled={create.isPending || blocked} className="shrink-0">
          {create.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {create.isPending ? "Creating…" : "Create deck"}
        </Button>
      </div>
    </div>
  );
}
