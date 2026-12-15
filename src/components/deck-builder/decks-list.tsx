"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Copy,
  LayoutGrid,
  Layers,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import {
  CreateDeckDialog,
  type CreateDeckView,
} from "@/components/deck-builder/create-deck-dialog";
import { DeckCover } from "@/components/deck-builder/deck-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useDecks,
  useDeleteDeck,
  useDuplicateDeck,
  type DeckSummary,
} from "@/hooks/use-decks";
import {
  usePasteImport,
  usePasteShortcutLabel,
} from "@/hooks/use-paste-import";
import type { DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const DECK_SIZE = 60;

type FormatFilter = DeckFormat | "all";

const FORMAT_FILTER_LABELS: Record<FormatFilter, string> = {
  all: "All formats",
  standard: "Standard",
  expanded: "Expanded",
};

type CreateRequest = {
  open: boolean;
  view: CreateDeckView;
  importInput: string;
  autoStart: boolean;
  nonce: number;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isDraft(deck: DeckSummary) {
  return deck.card_count < DECK_SIZE;
}

export function DecksList() {
  const { data: decks, isLoading, error } = useDecks();
  const removeDeck = useDeleteDeck();
  const duplicate = useDuplicateDeck();
  const [q, setQ] = useState("");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [pendingDelete, setPendingDelete] = useState<DeckSummary | null>(null);
  const [create, setCreate] = useState<CreateRequest>({
    open: false,
    view: "choose",
    importInput: "",
    autoStart: false,
    nonce: 0,
  });
  const pasteShortcut = usePasteShortcutLabel();

  function openCreate(view: CreateDeckView = "choose", importInput = "") {
    setCreate((r) => ({
      open: true,
      view,
      importInput,
      autoStart: Boolean(importInput),
      nonce: r.nonce + 1,
    }));
  }

  usePasteImport(
    (text) => openCreate("import", text),
    !create.open && !pendingDelete,
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (decks ?? []).filter(
      (d) =>
        (formatFilter === "all" || d.format === formatFilter) &&
        (!needle || d.name.toLowerCase().includes(needle)),
    );
  }, [decks, q, formatFilter]);

  const hasDecks = (decks?.length ?? 0) > 0;
  const actions = (deck: DeckSummary) => ({
    onDuplicate: () => duplicate.mutate(deck.id),
    onDelete: () => setPendingDelete(deck),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Decks</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build and manage your decks.
          </p>
        </div>
        <Button onClick={() => openCreate()}>
          <Plus className="size-4" />
          Create Deck
        </Button>
      </div>

      {hasDecks ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search decks…"
                value={q}
                onValueChange={setQ}
                aria-label="Search decks"
              />
            </div>
            <div className="flex items-center gap-2 sm:ml-auto">
              <Select
                value={formatFilter}
                onValueChange={(v) =>
                  setFormatFilter((v ?? "all") as FormatFilter)
                }
              >
                <SelectTrigger
                  className="w-[150px]"
                  aria-label="Filter by format"
                >
                  <SelectValue>
                    {(v: FormatFilter) => FORMAT_FILTER_LABELS[v]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FORMAT_FILTER_LABELS).map(([id, label]) => (
                    <SelectItem key={id} value={id}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="ml-auto flex rounded-md border p-0.5 sm:ml-0">
                {(
                  [
                    ["grid", "Grid view", LayoutGrid],
                    ["list", "List view", List],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    className={cn(
                      "rounded p-1.5 transition",
                      view === value
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setView(value)}
                    aria-label={label}
                    aria-pressed={view === value}
                  >
                    <Icon className="size-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <h2 className="flex items-baseline gap-2 text-base font-semibold">
            Your Decks
            <span className="text-sm font-normal text-muted-foreground">
              {decks!.length} {decks!.length === 1 ? "deck" : "decks"}
            </span>
          </h2>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading decks…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center text-sm">
          <p className="font-medium text-destructive">
            Couldn&apos;t load decks
          </p>
          <p className="mt-1 text-muted-foreground">{error.message}</p>
        </div>
      ) : !hasDecks ? (
        <EmptyState onCreate={() => openCreate()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-14 text-center">
          <p className="font-medium">No decks match</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search or format filter.
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((deck) => (
            <DeckGridCard key={deck.id} deck={deck} {...actions(deck)} />
          ))}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {filtered.map((deck) => (
            <DeckListRow key={deck.id} deck={deck} {...actions(deck)} />
          ))}
        </div>
      )}

      <CreateDeckDialog
        key={create.nonce}
        open={create.open}
        onOpenChange={(open) => setCreate((r) => ({ ...r, open }))}
        initialView={create.view}
        importInput={create.importInput}
        autoStartImport={create.autoStart}
        defaultFormat={formatFilter === "all" ? "standard" : formatFilter}
        pasteShortcut={pasteShortcut}
      />

      <Dialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{pendingDelete?.name}”?</DialogTitle>
            <DialogDescription>
              The deck list is removed. Cards stay in your collection.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDelete) removeDeck.mutate(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              <Trash2 className="size-4" />
              Delete deck
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type DeckActionsProps = {
  deck: DeckSummary;
  onDuplicate: () => void;
  onDelete: () => void;
};

function DeckActions({ deck, onDuplicate, onDelete }: DeckActionsProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${deck.name}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem render={<Link href={`/decks/${deck.id}`} />}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDuplicate}>
          <Copy />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DeckBadges({
  deck,
  className,
}: {
  deck: DeckSummary;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Badge className="bg-background/95 text-foreground capitalize shadow-sm ring-1 ring-foreground/10">
        {deck.format}
      </Badge>
      {isDraft(deck) ? (
        <Badge className="bg-amber-100 text-amber-800 shadow-sm ring-1 ring-amber-200">
          Draft
        </Badge>
      ) : null}
    </div>
  );
}

function DeckMeta({ deck }: { deck: DeckSummary }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Layers className="size-3.5" />
      <span className={cn("tabular-nums", isDraft(deck) && "text-amber-700")}>
        {deck.card_count}/{DECK_SIZE} cards
      </span>
      <span aria-hidden>·</span>
      <span className="capitalize">{deck.format}</span>
    </span>
  );
}

function DeckGridCard({ deck, ...actions }: DeckActionsProps) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition hover:border-primary/40 hover:shadow-md">
      <Link
        href={`/decks/${deck.id}`}
        className="relative block aspect-[4/3] overflow-hidden bg-muted"
      >
        <DeckCover
          src={deck.cover_image_url ?? deck.fallback_cover}
          name={deck.name}
          className="absolute inset-0 rounded-none shadow-none ring-0 transition duration-300 group-hover:scale-[1.02]"
        />
        <DeckBadges deck={deck} className="absolute top-2 left-2" />
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/decks/${deck.id}`} className="min-w-0 flex-1">
            <h3 className="truncate font-semibold">{deck.name}</h3>
          </Link>
          <div className="-mt-1 -mr-1">
            <DeckActions deck={deck} {...actions} />
          </div>
        </div>
        <DeckMeta deck={deck} />
        <span className="text-[11px] text-muted-foreground">
          Updated {formatDate(deck.updated_at)}
        </span>
      </div>
    </div>
  );
}

function DeckListRow({ deck, ...actions }: DeckActionsProps) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Link
        href={`/decks/${deck.id}`}
        className="relative block aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-md bg-muted"
      >
        <DeckCover
          src={deck.cover_image_url ?? deck.fallback_cover}
          name={deck.name}
          className="absolute inset-0 rounded-none shadow-none ring-0"
        />
      </Link>
      <Link href={`/decks/${deck.id}`} className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{deck.name}</span>
          {isDraft(deck) ? (
            <Badge className="bg-amber-100 text-amber-800 ring-1 ring-amber-200">
              Draft
            </Badge>
          ) : null}
        </div>
        <DeckMeta deck={deck} />
      </Link>
      <span className="hidden w-28 text-right text-xs text-muted-foreground md:block">
        {formatDate(deck.updated_at)}
      </span>
      <DeckActions deck={deck} {...actions} />
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="rounded-2xl border bg-card px-6 py-16 text-center">
      <div className="mx-auto mb-6 flex h-24 w-40 items-end justify-center">
        {[-12, 0, 12].map((rotate, i) => (
          <div
            key={rotate}
            style={{ transform: `rotate(${rotate}deg)` }}
            className={cn(
              "-mx-3 aspect-[245/342] w-14 rounded-md border bg-background shadow-sm",
              i === 1 && "z-10 -translate-y-2 border-primary/50 bg-primary/10",
            )}
          />
        ))}
      </div>
      <h2 className="text-lg font-semibold">Build your first deck</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Start from a tournament list, import one from Limitless or TCG Live, or
        build from scratch. Cards you don&apos;t own stay greyed out so you know
        what to pick up.
      </p>
      <Button className="mt-6" onClick={onCreate}>
        <Plus className="size-4" />
        Create Deck
      </Button>
    </div>
  );
}
