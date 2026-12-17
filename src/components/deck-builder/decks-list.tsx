"use client";

import { useMemo, useState, type ComponentType, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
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
import { ViewDeckDialog } from "@/components/deck-builder/view-deck-dialog";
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
import { useOwnedQuantityMap } from "@/hooks/use-collection";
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
import {
  countByFormat,
  countByStatus,
  DECK_SIZE,
  filterDecks,
  ownershipLabel,
  sortDecks,
  withDeckStats,
  type DeckSort,
  type DeckStats,
  type DeckStatus,
  type DeckWithStats,
  type FormatFilter,
  type StatusFilter,
} from "@/lib/decks/status";
import { cn } from "@/lib/utils";

type DeckRow = DeckWithStats<DeckSummary>;

type CreateRequest = {
  open: boolean;
  view: CreateDeckView;
  importInput: string;
  autoStart: boolean;
  nonce: number;
};

const SORT_LABELS: Record<DeckSort, string> = {
  updated: "Recently updated",
  name_asc: "Name (A–Z)",
  name_desc: "Name (Z–A)",
  most_complete: "Most complete",
  least_complete: "Least complete",
};

const STATUS_META: Record<
  DeckStatus,
  {
    label: string;
    icon: ComponentType<{ className?: string }>;
    className: string;
  }
> = {
  ready: {
    label: "Ready",
    icon: CheckCircle2,
    className:
      "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-500/35",
  },
  missing_cards: {
    label: "Missing Cards",
    icon: Layers,
    className:
      "bg-amber-100 text-amber-900 ring-1 ring-amber-200/80 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-500/35",
  },
  draft: {
    label: "Draft",
    icon: Pencil,
    className:
      "bg-violet-100 text-violet-800 ring-1 ring-violet-200/80 dark:bg-violet-500/20 dark:text-violet-200 dark:ring-violet-500/35",
  },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function DeckListViewToggle({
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
      {(
        [
          ["grid", "Grid view", LayoutGrid],
          ["list", "List view", List],
        ] as const
      ).map(([mode, label, Icon]) => (
        <button
          key={mode}
          type="button"
          className={cn(
            "rounded-md p-1.5 transition-colors",
            value === mode
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          onClick={() => onChange(mode)}
          aria-label={label}
          aria-pressed={value === mode}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

function DeckFilterPillsRow({
  formatFilter,
  setFormatFilter,
  formatCounts,
  statusFilter,
  setStatusFilter,
  statusCounts,
  className,
}: {
  formatFilter: FormatFilter;
  setFormatFilter: (value: FormatFilter) => void;
  formatCounts: ReturnType<typeof countByFormat>;
  statusFilter: StatusFilter;
  setStatusFilter: Dispatch<SetStateAction<StatusFilter>>;
  statusCounts: ReturnType<typeof countByStatus>;
  className?: string;
}) {
  return (
    <div className={cn("-mx-1 flex gap-2 overflow-x-auto px-1", className)}>
      <FilterPill
        active={formatFilter === "all"}
        onClick={() => setFormatFilter("all")}
        label={`All Decks (${formatCounts.all})`}
      />
      <FilterPill
        active={formatFilter === "standard"}
        onClick={() => setFormatFilter("standard")}
        label={`Standard (${formatCounts.standard})`}
      />
      <FilterPill
        active={formatFilter === "expanded"}
        onClick={() => setFormatFilter("expanded")}
        label={`Expanded (${formatCounts.expanded})`}
      />
      <span
        aria-hidden
        className="mx-1 hidden h-7 w-px shrink-0 self-center bg-border sm:block"
      />
      <FilterPill
        active={statusFilter === "ready"}
        onClick={() =>
          setStatusFilter((s) => (s === "ready" ? "all" : "ready"))
        }
        label={`Ready (${statusCounts.ready})`}
        tone="ready"
      />
      <FilterPill
        active={statusFilter === "missing_cards"}
        onClick={() =>
          setStatusFilter((s) => (s === "missing_cards" ? "all" : "missing_cards"))
        }
        label={`Missing Cards (${statusCounts.missing_cards})`}
        tone="missing"
      />
      <FilterPill
        active={statusFilter === "draft"}
        onClick={() => setStatusFilter((s) => (s === "draft" ? "all" : "draft"))}
        label={`Draft (${statusCounts.draft})`}
        tone="draft"
      />
    </div>
  );
}

export function DecksList() {
  const { data: decks, isLoading, error } = useDecks();
  const { data: ownedMap } = useOwnedQuantityMap();
  const removeDeck = useDeleteDeck();
  const duplicate = useDuplicateDeck();
  const [q, setQ] = useState("");
  const [formatFilter, setFormatFilter] = useState<FormatFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<DeckSort>("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [pendingDelete, setPendingDelete] = useState<DeckSummary | null>(null);
  const [viewing, setViewing] = useState<DeckSummary | null>(null);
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
    !create.open && !pendingDelete && !viewing,
  );

  const withStats = useMemo(
    () => withDeckStats(decks ?? [], ownedMap),
    [decks, ownedMap],
  );

  const formatCounts = useMemo(
    () => countByFormat(withStats, statusFilter),
    [withStats, statusFilter],
  );
  const statusCounts = useMemo(
    () => countByStatus(withStats, formatFilter),
    [withStats, formatFilter],
  );

  const visible = useMemo(
    () =>
      sortDecks(
        filterDecks(withStats, {
          query: q,
          format: formatFilter,
          status: statusFilter,
        }),
        sort,
      ),
    [withStats, q, formatFilter, statusFilter, sort],
  );

  const hasDecks = (decks?.length ?? 0) > 0;
  const actions = (deck: DeckSummary) => ({
    onView: () => setViewing(deck),
    onDuplicate: () => duplicate.mutate(deck.id),
    onDelete: () => setPendingDelete(deck),
  });

  const sortSelect = (
    <Select
      value={sort}
      onValueChange={(v) => setSort((v ?? "updated") as DeckSort)}
    >
      <SelectTrigger
        className="h-10 w-full min-w-0 sm:h-8 sm:w-[11.25rem]"
        aria-label="Sort decks"
      >
        <SelectValue>{(v: DeckSort) => SORT_LABELS[v]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(SORT_LABELS) as DeckSort[]).map((id) => (
          <SelectItem key={id} value={id}>
            {SORT_LABELS[id]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <header className="-mx-4 border-b bg-card sm:mx-0 sm:border-0 sm:bg-transparent">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:items-end sm:px-0 sm:py-0">
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight sm:text-2xl">
              Your Decks
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
              Manage your Pokémon TCG decks.
            </p>
          </div>
          <Button
            onClick={() => openCreate()}
            className="hidden shrink-0 sm:inline-flex"
          >
            <Plus className="size-4" />
            Create Deck
          </Button>
        </div>

        {hasDecks ? (
          <>
            <div className="border-t px-4 py-2 sm:hidden">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-10 rounded-xl pl-9"
                  placeholder="Search decks…"
                  value={q}
                  onValueChange={setQ}
                  aria-label="Search decks"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 border-t px-4 py-2 sm:hidden">
              <div className="min-w-0 flex-1">{sortSelect}</div>
              <DeckListViewToggle value={view} onChange={setView} />
            </div>

            <div className="border-t px-4 py-2 sm:hidden">
              <DeckFilterPillsRow
                formatFilter={formatFilter}
                setFormatFilter={setFormatFilter}
                formatCounts={formatCounts}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                statusCounts={statusCounts}
              />
            </div>

            <div className="hidden items-center gap-2 py-4 sm:flex">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search decks…"
                  value={q}
                  onValueChange={setQ}
                  aria-label="Search decks"
                />
              </div>
              {sortSelect}
              <DeckListViewToggle value={view} onChange={setView} />
            </div>

            <div className="hidden pb-1 sm:block">
              <DeckFilterPillsRow
                formatFilter={formatFilter}
                setFormatFilter={setFormatFilter}
                formatCounts={formatCounts}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                statusCounts={statusCounts}
              />
            </div>
          </>
        ) : null}
      </header>

      {!create.open ? (
        <Button
          type="button"
          size="icon-lg"
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg sm:hidden"
          aria-label="Create deck"
          onClick={() => openCreate()}
        >
          <Plus className="size-6" />
        </Button>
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
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-14 text-center">
          <p className="font-medium">No decks match</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search, format, or status filter.
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((deck) => (
            <DeckGridCard key={deck.id} deck={deck} {...actions(deck)} />
          ))}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {visible.map((deck) => (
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

      <ViewDeckDialog
        deckId={viewing?.id ?? null}
        deckName={viewing?.name ?? ""}
        coverUrl={viewing?.cover_image_url ?? viewing?.fallback_cover}
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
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

function FilterPill({
  active,
  onClick,
  label,
  tone,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  tone?: "ready" | "missing" | "draft";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition",
        active
          ? tone === "ready"
            ? "border-emerald-600 bg-emerald-600 text-white"
            : tone === "missing"
              ? "border-amber-600 bg-amber-600 text-white"
              : tone === "draft"
                ? "border-violet-600 bg-violet-600 text-white"
                : "border-primary bg-primary text-primary-foreground"
          : tone === "ready"
            ? "border-emerald-200 bg-background text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/40 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
            : tone === "missing"
              ? "border-amber-200 bg-background text-amber-900 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-300 dark:hover:bg-amber-500/10"
              : tone === "draft"
                ? "border-violet-200 bg-background text-violet-800 hover:bg-violet-50 dark:border-violet-500/40 dark:text-violet-300 dark:hover:bg-violet-500/10"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}

function DeckStatusBadge({
  status,
  className,
}: {
  status: DeckStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <Badge
      className={cn(
        "h-6 gap-1 px-1.5 text-[11px] font-semibold shadow-sm",
        meta.className,
        className,
      )}
    >
      <Icon className="size-3" />
      {meta.label}
    </Badge>
  );
}

function OwnershipBlock({ stats }: { stats: DeckStats }) {
  const complete = stats.collectionComplete && stats.requiredCardCount > 0;
  const label = ownershipLabel(stats);
  const ratio =
    stats.requiredCardCount > 0
      ? Math.min(1, stats.ownedCardCount / stats.requiredCardCount)
      : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <BookOpen className="size-3.5 shrink-0" />
          <span className="truncate tabular-nums">
            {stats.ownedCardCount} / {stats.requiredCardCount} owned
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 font-medium tabular-nums",
            complete ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400",
          )}
        >
          {label}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Collection ownership"
        aria-valuemin={0}
        aria-valuemax={stats.requiredCardCount || 0}
        aria-valuenow={stats.ownedCardCount}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            complete ? "bg-emerald-500" : "bg-amber-500",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

type DeckCardProps = {
  deck: DeckRow;
  onView: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

function DeckActions({ deck, onView, onDuplicate, onDelete }: DeckCardProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${deck.name}`}
            onClick={(e) => e.preventDefault()}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onClick={(e) => {
            e.preventDefault();
            onView();
          }}
        >
          <Eye />
          View deck
        </DropdownMenuItem>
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

function DeckGridCard({ deck, ...actions }: DeckCardProps) {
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
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-linear-to-b from-black/25 to-transparent" />
        <Badge className="absolute top-2 left-2 h-6 bg-background/95 px-1.5 text-[11px] font-semibold text-foreground capitalize shadow-sm ring-1 ring-foreground/10">
          {deck.format}
        </Badge>
        <DeckStatusBadge
          status={deck.stats.status}
          className="absolute top-2 right-2"
        />
      </Link>
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/decks/${deck.id}`} className="min-w-0 flex-1">
            <h3 className="truncate font-semibold">{deck.name}</h3>
          </Link>
          <div
            className="-mt-1 -mr-1"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <DeckActions deck={deck} {...actions} />
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Layers className="size-3.5 shrink-0" />
          <span className="tabular-nums">
            {deck.card_count} / {DECK_SIZE} cards
          </span>
        </span>
        <OwnershipBlock stats={deck.stats} />
        <span className="mt-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Calendar className="size-3 shrink-0" />
          Updated {formatDate(deck.updated_at)}
        </span>
      </div>
    </div>
  );
}

function DeckListRow({ deck, ...actions }: DeckCardProps) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Link
        href={`/decks/${deck.id}`}
        className="relative block aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md bg-muted"
      >
        <DeckCover
          src={deck.cover_image_url ?? deck.fallback_cover}
          name={deck.name}
          className="absolute inset-0 rounded-none shadow-none ring-0"
        />
      </Link>
      <Link href={`/decks/${deck.id}`} className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-medium">{deck.name}</span>
          <Badge className="h-5 bg-muted px-1.5 text-[10px] font-medium capitalize">
            {deck.format}
          </Badge>
          <DeckStatusBadge status={deck.stats.status} className="h-5" />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Layers className="size-3.5" />
            {deck.card_count}/{DECK_SIZE}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <BookOpen className="size-3.5" />
            {deck.stats.ownedCardCount}/{deck.stats.requiredCardCount} owned
          </span>
          <span
            className={cn(
              "font-medium",
              deck.stats.collectionComplete
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-amber-700 dark:text-amber-400",
            )}
          >
            {ownershipLabel(deck.stats)}
          </span>
        </div>
      </Link>
      <span className="hidden w-28 text-right text-xs text-muted-foreground md:block">
        {formatDate(deck.updated_at)}
      </span>
      <div onClick={(e) => e.stopPropagation()}>
        <DeckActions deck={deck} {...actions} />
      </div>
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
      <Button className="mt-6 hidden sm:inline-flex" onClick={onCreate}>
        <Plus className="size-4" />
        Create Deck
      </Button>
      <p className="mt-6 text-sm text-muted-foreground sm:hidden">
        Tap the + button below to create a deck.
      </p>
    </div>
  );
}
