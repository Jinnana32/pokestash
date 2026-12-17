"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, RotateCcw, ScanSearch, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ImportCardPreview } from "@/lib/decks/import-types";
import type { DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

import { useDeckImageRecognition, useRecognitionIndex } from "../hooks/useDeckImageRecognition";
import type { ReviewItem } from "../services/deckReconstructor";
import type { IndexRow, RecognizedCard } from "../types/deckRecognition";
import { previewFromRow } from "../utils/cardPreview";
import { ImagePreview, type CellTone } from "./ImagePreview";
import { ImageUploader } from "./ImageUploader";
import { RecognitionProgress } from "./RecognitionProgress";
import { filterOf, RecognitionResults } from "./RecognitionResults";

export const IMAGE_IMPORT_COPY = {
  upload: {
    title: "Import from Image",
    description: "Upload a tournament deck poster or screenshot and automatically convert it into a deck list.",
  },
  review: {
    title: "Review Detected Cards",
    description: "Check each card and quantity against your image. Nothing is saved until you create the deck.",
  },
};

const SUGGESTION_COUNT = 6;

function itemsFrom(cards: RecognizedCard[], rowsById: Map<string, IndexRow>): ReviewItem[] {
  return cards.map((rc) => {
    const row = rc.match ? rowsById.get(rc.match.cardId) : undefined;
    return {
      key: `cell-${rc.cell.index}`,
      cellIndex: rc.cell.index,
      card: row ? previewFromRow(row) : null,
      quantity: rc.quantity,
      status: rc.status,
      reviewed: false,
    };
  });
}

function deckNameFrom(file: File | null) {
  const base = file?.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
  const meaningful = base && /[a-z]{3}/i.test(base) && !/^(image|screenshot|img|photo)\b/i.test(base);
  return meaningful ? base.slice(0, 80) : "Imported deck";
}

export function ImageImportPanel({
  active = true,
  defaultFormat,
  onReviewChange,
  onCreated,
  onCancel,
}: {
  active?: boolean;
  defaultFormat: DeckFormat;
  onReviewChange?: (reviewing: boolean) => void;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const index = useRecognitionIndex(true);
  const rows = index.data?.rows;
  const { state, selectFile, start, regrid, cancel, remove } = useDeckImageRecognition(rows);
  const rowsById = useMemo(() => new Map((rows ?? []).map((r) => [r[0], r])), [rows]);

  const [items, setItems] = useState<ReviewItem[]>([]);
  const [seenCards, setSeenCards] = useState(state.cards);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [redrawing, setRedrawing] = useState(false);

  if (seenCards !== state.cards) {
    setSeenCards(state.cards);
    setItems(itemsFrom(state.cards, rowsById));
    setActiveKey(null);
    setRedrawing(false);
  }

  const reviewing = state.phase === "review";
  useEffect(() => onReviewChange?.(reviewing || state.phase === "no_grid"), [reviewing, state.phase, onReviewChange]);

  const recognized = useMemo(() => new Map(state.cards.map((c) => [c.cell.index, c])), [state.cards]);

  const suggestionsFor = useCallback(
    (cellIndex: number | null): ImportCardPreview[] => {
      if (cellIndex === null) return [];
      const seen = new Set<string>();
      const out: ImportCardPreview[] = [];
      for (const c of recognized.get(cellIndex)?.candidates ?? []) {
        const row = rowsById.get(c.cardId);
        if (!row || seen.has(c.cardId)) continue;
        seen.add(c.cardId);
        out.push(previewFromRow(row));
        if (out.length === SUGGESTION_COUNT) break;
      }
      return out;
    },
    [recognized, rowsById],
  );

  const itemByCell = useMemo(() => new Map(items.map((i) => [i.cellIndex, i])), [items]);
  const toneOf = useCallback(
    (cellIndex: number): CellTone => {
      const item = itemByCell.get(cellIndex);
      if (!item) return "removed";
      const bucket = filterOf(item);
      return bucket === "matched" ? "matched" : bucket === "unmatched" ? "unmatched" : "review";
    },
    [itemByCell],
  );

  function focusCell(cellIndex: number) {
    const key = `cell-${cellIndex}`;
    if (!items.some((i) => i.key === key)) return;
    setActiveKey(key);
    document.getElementById(`image-review-${key}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  const activeCell = items.find((i) => i.key === activeKey)?.cellIndex ?? null;
  const size = state.imageSize;

  const indexStatus = index.isLoading ? (
    <p className="flex items-center gap-2 text-xs text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin" />
      Loading the card catalog for matching…
    </p>
  ) : index.error ? (
    <p className="flex items-center gap-2 text-xs text-destructive">
      <AlertTriangle className="size-3.5" />
      {index.error.message}
      <Button size="xs" variant="outline" onClick={() => index.refetch()}>
        Retry
      </Button>
    </p>
  ) : null;

  if (state.phase === "idle" || !state.previewUrl || !size) {
    return (
      <div className="flex flex-col gap-3">
        <ImageUploader onFile={selectFile} error={state.error?.message} disabled={!active} />
        {indexStatus}
        <div className="flex justify-end">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  const preview = (manual: boolean) => (
    <ImagePreview
      src={state.previewUrl!}
      width={size.width}
      height={size.height}
      cells={state.layout?.cells}
      toneOf={reviewing ? toneOf : undefined}
      activeCell={activeCell}
      onCellClick={focusCell}
      manualGrid={manual}
      onManualGrid={regrid}
      onCancelManualGrid={reviewing ? () => setRedrawing(false) : undefined}
    />
  );

  if (state.phase === "review") {
    return (
      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:min-h-0 lg:overflow-y-auto">
          {preview(redrawing)}
          <p className="mt-2 text-[11px] text-muted-foreground">
            {redrawing
              ? "Draw the grid around the deck cards. Featured cards outside it are ignored."
              : `${state.layout?.cells.length ?? 0} cards detected. Click a card to find it in the list.`}
          </p>
        </div>
        <RecognitionResults
          items={items}
          onItemsChange={setItems}
          recognized={recognized}
          suggestionsFor={suggestionsFor}
          imageSrc={state.previewUrl}
          imageWidth={size.width}
          imageHeight={size.height}
          notes={state.notes}
          activeKey={activeKey}
          onActiveKey={setActiveKey}
          defaultFormat={defaultFormat}
          defaultName={deckNameFrom(state.file)}
          onRedrawGrid={() => setRedrawing(true)}
          onStartOver={remove}
          onCreated={(deckId) => {
            onCreated();
            router.push(`/decks/${deckId}`);
          }}
        />
      </div>
    );
  }

  if (state.phase === "no_grid") {
    return (
      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="lg:min-h-0 lg:overflow-y-auto">{preview(true)}</div>
        <div className="flex flex-col gap-3 text-sm">
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            We couldn&apos;t find a card grid automatically. Drag a rectangle around the deck cards on the image, then
            enter how many rows and columns it has.
          </p>
          <p className="text-xs text-muted-foreground">
            Include only the decklist grid. Leave out large featured cards, titles and player names.
          </p>
          <div className="mt-auto flex justify-end gap-2">
            <Button variant="outline" onClick={remove}>
              Use another image
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className={cn("mx-auto w-full", size.height > size.width ? "max-w-sm" : "max-w-xl")}>
        {preview(false)}
      </div>
      {state.phase === "processing" ? (
        <RecognitionProgress stage={state.stage} done={state.done} total={state.total} onCancel={cancel} />
      ) : (
        <>
          {state.error ? (
            <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-200">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {state.error.message}
            </p>
          ) : null}
          {indexStatus}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex gap-1.5">
              <Button size="sm" variant="ghost" onClick={remove}>
                <Trash2 className="size-3.5" />
                Remove image
              </Button>
            </span>
            <span className="flex gap-2">
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button onClick={start} disabled={!rows?.length}>
                {state.error ? <RotateCcw className="size-4" /> : <ScanSearch className="size-4" />}
                {state.error ? "Try again" : "Read cards"}
              </Button>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
