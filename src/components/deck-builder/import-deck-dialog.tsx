"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardPaste,
  ExternalLink,
  Link2,
  Loader2,
  Minus,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import {
  LocationToggle,
  readSavedLocation,
} from "@/components/deck-builder/add-to-collection-popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  useCardPrintings,
  useCreateDeckFromCards,
  useParseImport,
} from "@/hooks/use-deck-import";
import type { CardPrinting } from "@/lib/cards/printings";
import { detectSource, SUPPORTED_SOURCES } from "@/lib/decks/detect-source";
import type {
  ImportCardPreview,
  ImportEntry,
  ImportSection,
  ParsedImport,
} from "@/lib/decks/import-types";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const SECTIONS: { key: ImportSection; label: string }[] = [
  { key: "pokemon", label: "Pokémon" },
  { key: "trainer", label: "Trainer" },
  { key: "energy", label: "Energy" },
];

function printingToPreview(p: CardPrinting): ImportCardPreview {
  return {
    id: p.id,
    name: p.name,
    setId: p.setId,
    setName: p.setName,
    setCode: p.setCode,
    number: p.number,
    supertype: p.supertype,
    imageSmall: p.imageSmall,
  };
}

/** Validation message for the paste box, or null when the input can be imported. */
export function importInputError(input: string): string | null {
  const source = detectSource(input);
  if (source.kind === "unsupported-url") {
    return `We don't recognise that link yet. Supported: ${SUPPORTED_SOURCES.join(", ")}.`;
  }
  if (source.kind === "unknown")
    return "Paste a supported link or a decklist with one card per line.";
  return null;
}

export function PrintingPicker({
  entry,
  onChoose,
}: {
  entry: Pick<ImportEntry, "card" | "name">;
  onChoose: (card: ImportCardPreview) => void;
}) {
  const [open, setOpen] = useState(false);
  const printings = useCardPrintings(entry.card?.name ?? entry.name, open);
  const label = entry.card
    ? `${entry.card.setCode} ${entry.card.number}`
    : "Choose a printing";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "flex max-w-full shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition hover:border-primary/50",
              entry.card
                ? "text-muted-foreground"
                : "border-amber-300 bg-amber-50 text-amber-800",
            )}
          >
            <span className="truncate">{label}</span>
            <ChevronDown className="size-3 shrink-0" />
          </button>
        }
      />
      <PopoverContent side="bottom" align="end" className="w-80 p-1.5">
        <div className="px-1.5 pt-1 pb-1.5 text-xs font-semibold">
          Printings of {entry.card?.name ?? entry.name}
        </div>
        <div className="max-h-72 space-y-0.5 overflow-y-auto">
          {printings.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Loading printings…
            </div>
          ) : printings.error ? (
            <p className="py-6 text-center text-xs text-destructive">
              {printings.error.message}
            </p>
          ) : !printings.data?.length ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No printings found.
            </p>
          ) : (
            printings.data.map((p) => {
              const active = entry.card?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChoose(printingToPreview(p));
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition hover:bg-muted",
                    active && "bg-primary/10",
                  )}
                >
                  <span className="relative h-10 w-7 shrink-0 overflow-hidden rounded-[3px] bg-muted">
                    {p.imageSmall ? (
                      <Image
                        src={p.imageSmall}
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
                      {p.setName}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {p.setCode} {p.number}
                      {p.releaseDate ? ` · ${p.releaseDate.slice(0, 4)}` : ""}
                    </span>
                  </span>
                  {p.standardLegal ? (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      Standard
                    </Badge>
                  ) : null}
                  {active ? (
                    <Check className="size-3.5 shrink-0 text-primary" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ReviewRow({
  entry,
  onCount,
  onChoose,
}: {
  entry: ImportEntry;
  onCount: (count: number) => void;
  onChoose: (card: ImportCardPreview) => void;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-2.5 px-2.5 py-1.5",
        !entry.card && "bg-amber-50/60",
      )}
    >
      <span className="relative h-11 w-8 shrink-0 overflow-hidden rounded-[3px] bg-muted">
        {entry.card?.imageSmall ? (
          <Image
            src={entry.card.imageSmall}
            alt=""
            fill
            sizes="32px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <span className="flex h-full items-center justify-center text-amber-600">
            <AlertTriangle className="size-3.5" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {entry.card?.name ?? entry.name}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {entry.card
            ? entry.card.setName
            : `Couldn't match${entry.set ? ` ${entry.set} ${entry.number}` : ""}. Choose a printing.`}
        </span>
      </span>
      <PrintingPicker entry={entry} onChoose={onChoose} />
      <span className="flex shrink-0 items-center gap-0.5">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={entry.count === 1 ? "Remove" : "Fewer"}
          onClick={() => onCount(entry.count - 1)}
        >
          <Minus className="size-3" />
        </Button>
        <span className="w-5 text-center text-sm font-semibold tabular-nums">
          {entry.count}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="More"
          disabled={entry.count >= 60}
          onClick={() => onCount(entry.count + 1)}
        >
          <Plus className="size-3" />
        </Button>
      </span>
    </li>
  );
}

function ReviewStep({
  parsed,
  defaultFormat,
  onBack,
  onCreated,
}: {
  parsed: ParsedImport;
  defaultFormat: DeckFormat;
  onBack: () => void;
  onCreated: (deckId: string) => void;
}) {
  const [entries, setEntries] = useState(parsed.entries);
  const [name, setName] = useState(parsed.title);
  const [format, setFormat] = useState<DeckFormat>(defaultFormat);
  const [addToCollection, setAddToCollection] = useState(false);
  const [location, setLocation] = useState<CollectionLocation>(() =>
    typeof window === "undefined" ? "binder" : readSavedLocation(),
  );
  const create = useCreateDeckFromCards();

  const total = entries.reduce((sum, e) => sum + (e.card ? e.count : 0), 0);
  const skipped = entries.filter((e) => !e.card);
  const skippedCount = skipped.reduce((sum, e) => sum + e.count, 0);

  function update(key: string, patch: Partial<ImportEntry> | null) {
    setEntries((prev) =>
      patch === null
        ? prev.filter((e) => e.key !== key)
        : prev.map((e) => (e.key === key ? { ...e, ...patch } : e)),
    );
  }

  function submit() {
    const cards = entries
      .filter(
        (e): e is ImportEntry & { card: ImportCardPreview } =>
          !!e.card && e.count > 0,
      )
      .map((e) => ({ cardId: e.card.id, quantity: e.count }));
    create.mutate(
      {
        name: name.trim() || "Imported deck",
        format,
        cards,
        addToCollection: addToCollection ? { location } : undefined,
      },
      {
        onSuccess: ({ deckId, addedToCollection, collectionError }) => {
          if (collectionError) {
            toast.warning(
              "Deck created, but the collection couldn't be updated",
              { description: collectionError },
            );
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onBack}
          aria-label="Back to paste"
        >
          <ArrowLeft className="size-4" />
        </Button>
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
                format === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <span
          className={cn(
            "ml-auto rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums",
            total === 60
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-700",
          )}
        >
          {total}/60
        </span>
        {parsed.sourceUrl ? (
          <a
            href={parsed.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground hover:text-foreground"
            aria-label="Open source"
            title="Open source"
          >
            <ExternalLink className="size-4" />
          </a>
        ) : null}
      </div>

      {skipped.length ? (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          {skipped.length} {skipped.length === 1 ? "card" : "cards"} (
          {skippedCount} {skippedCount === 1 ? "copy" : "copies"}) couldn&apos;t
          be matched. Choose a printing, or they&apos;ll be skipped.
        </p>
      ) : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {SECTIONS.map(({ key, label }) => {
          const rows = entries.filter((e) => e.section === key);
          if (!rows.length) return null;
          const count = rows.reduce((sum, e) => sum + e.count, 0);
          return (
            <section key={key}>
              <div className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {label} · {count}
              </div>
              <ul className="divide-y rounded-lg border bg-background">
                {rows.map((entry) => (
                  <ReviewRow
                    key={entry.key}
                    entry={entry}
                    onCount={(next) =>
                      update(entry.key, next <= 0 ? null : { count: next })
                    }
                    onChoose={(card) => update(entry.key, { card })}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center">
        <label className="flex flex-1 flex-wrap items-center gap-2 text-sm">
          <Checkbox
            checked={addToCollection}
            onCheckedChange={(v) => setAddToCollection(Boolean(v))}
          />
          <span>Also add missing copies to my collection</span>
          {addToCollection ? (
            <LocationToggle
              value={location}
              onChange={setLocation}
              className="w-48"
            />
          ) : null}
        </label>
        <Button
          onClick={submit}
          disabled={create.isPending || total === 0}
          className="shrink-0"
        >
          {create.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : null}
          {create.isPending ? "Creating…" : "Create deck"}
        </Button>
      </div>
    </div>
  );
}

function PasteStep({
  initialInput,
  autoStart,
  onParsed,
  onCancel,
}: {
  initialInput: string;
  autoStart: boolean;
  onParsed: (parsed: ParsedImport, input: string) => void;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState<"link" | "text">(() =>
    detectSource(initialInput).kind === "text" ? "text" : "link",
  );
  const [linkInput, setLinkInput] = useState(
    mode === "link" ? initialInput : "",
  );
  const [textInput, setTextInput] = useState(
    mode === "text" ? initialInput : "",
  );
  const input = mode === "link" ? linkInput : textInput;
  const [error, setError] = useState<string | null>(null);
  const { mutate, isPending } = useParseImport();
  const started = useRef(false);

  function run(text: string) {
    const invalid = importInputError(text);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    mutate(text, {
      onSuccess: (result) => onParsed(result, text),
      onError: (err) => setError(err.message),
    });
  }

  useEffect(() => {
    if (!autoStart || started.current || !initialInput) return;
    started.current = true;
    mutate(initialInput, {
      onSuccess: (result) => onParsed(result, initialInput),
      onError: (err) => setError(err.message),
    });
  }, [autoStart, initialInput, onParsed, mutate]);

  function handlePaste(
    event: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const text = event.clipboardData.getData("text").trim();
    const source = detectSource(text);
    if (source.kind === "limitless-list" || source.kind === "play-limitless") {
      event.preventDefault();
      setMode("link");
      setLinkInput(text);
      run(text);
    } else if (source.kind === "text" && mode === "link") {
      // A one-line input would flatten a pasted decklist, so move it to the export tab.
      event.preventDefault();
      setMode("text");
      setTextInput(text);
      setError(null);
    }
  }

  function edit(value: string) {
    if (mode === "link") setLinkInput(value);
    else setTextInput(value);
    if (error) setError(null);
  }

  if (isPending) {
    return (
      <div className="flex min-h-64 flex-1 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        Reading decklist and matching cards…
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(input);
      }}
    >
      <div className="flex gap-1 border-b">
        {(
          [
            ["link", "Limitless link", Link2],
            ["text", "TCG Live export", ClipboardPaste],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMode(value);
              setError(null);
            }}
            aria-pressed={mode === value}
            className={cn(
              "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition",
              mode === value
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {mode === "link" ? (
        <div className="space-y-1.5">
          <Input
            autoFocus
            value={linkInput}
            onValueChange={edit}
            onPaste={handlePaste}
            placeholder="Paste a Limitless decklist URL…"
            className="h-10"
            aria-invalid={error ? true : undefined}
          />
          <p className="text-xs text-muted-foreground">
            e.g. https://limitlesstcg.com/decks/list/31414 or a
            play.limitlesstcg.com player decklist
          </p>
        </div>
      ) : (
        <Textarea
          autoFocus
          value={textInput}
          onChange={(e) => edit(e.target.value)}
          onPaste={handlePaste}
          placeholder={
            "Paste a TCG Live deck export\n\nPokémon: 12\n4 Dreepy TWM 128\n3 Drakloak TWM 129\n…"
          }
          className="max-h-[45vh] min-h-48 font-mono text-xs"
          aria-invalid={error ? true : undefined}
        />
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={!input.trim()}>
          Import
        </Button>
      </div>
    </form>
  );
}

export const IMPORT_COPY = {
  paste: {
    title: "Import a deck",
    description:
      "Paste a decklist link or a TCG Live export. We'll match every card for you to review.",
  },
  review: {
    title: "Review imported deck",
    description:
      "Check counts and printings before creating the deck. You can change expansions later too.",
  },
} as const;

/** Paste then review steps, without the dialog chrome. */
export function ImportDeckPanel({
  initialInput = "",
  autoStart = false,
  defaultFormat = "standard",
  onReviewChange,
  onCreated,
  onCancel,
}: {
  initialInput?: string;
  autoStart?: boolean;
  defaultFormat?: DeckFormat;
  onReviewChange?: (reviewing: boolean) => void;
  onCancel?: () => void;
  /** Called after the deck is created, before navigating to it. */
  onCreated?: () => void;
}) {
  const router = useRouter();
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [lastInput, setLastInput] = useState<string | null>(null);
  const handleParsed = useCallback(
    (result: ParsedImport, input: string) => {
      setParsed(result);
      setLastInput(input);
      onReviewChange?.(true);
    },
    [onReviewChange],
  );

  return parsed ? (
    <ReviewStep
      parsed={parsed}
      defaultFormat={defaultFormat}
      onBack={() => {
        setParsed(null);
        onReviewChange?.(false);
      }}
      onCreated={(deckId) => {
        onCreated?.();
        router.push(`/decks/${deckId}`);
      }}
    />
  ) : (
    <PasteStep
      initialInput={lastInput ?? initialInput}
      autoStart={autoStart && lastInput === null}
      onParsed={handleParsed}
      onCancel={onCancel}
    />
  );
}
