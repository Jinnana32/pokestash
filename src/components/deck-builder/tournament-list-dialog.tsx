"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Search,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import {
  AddMissingCopiesField,
  readSavedLocation,
} from "@/components/deck-builder/add-to-collection-popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useOwnedQuantityMap } from "@/hooks/use-collection";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  useArchetypeResults,
  useArchetypes,
  useCreateDeckFromList,
  useDecklist,
  usePlayerResults,
  usePlayers,
  useTournamentStandings,
  useTournaments,
} from "@/hooks/use-meta";
import type {
  ArchetypeSummary,
  LimitlessArchetype,
  LimitlessCardEntry,
  LimitlessPlayerSummary,
  LimitlessTournament,
} from "@/lib/limitless/client";
import { candidateCardIds } from "@/lib/limitless/set-codes";
import type { CollectionLocation, DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const LIMITLESS = "https://limitlesstcg.com";
const RESULTS_PAGE_SIZE = 10;

function scrollOverflowParentToTop(node: HTMLElement | null) {
  let current = node?.parentElement ?? null;
  while (current) {
    const overflowY = getComputedStyle(current).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") {
      current.scrollTo({ top: 0 });
      return;
    }
    current = current.parentElement;
  }
}

function PaginatedList<T>({
  items,
  resetKey,
  getKey,
  renderItem,
}: {
  items: T[];
  resetKey: string;
  getKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pageState, setPageState] = useState({ key: resetKey, page: 0 });
  const page = pageState.key === resetKey ? pageState.page : 0;
  const pageCount = Math.max(1, Math.ceil(items.length / RESULTS_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * RESULTS_PAGE_SIZE;
  const visible = items.slice(start, start + RESULTS_PAGE_SIZE);

  function goTo(nextPage: number) {
    setPageState({ key: resetKey, page: nextPage });
    scrollOverflowParentToTop(rootRef.current);
  }

  if (!items.length) return null;

  return (
    <div ref={rootRef}>
      <p className="mb-2 text-xs text-muted-foreground">
        {items.length.toLocaleString()} list{items.length === 1 ? "" : "s"}
        {pageCount > 1
          ? ` · ${start + 1}–${Math.min(start + RESULTS_PAGE_SIZE, items.length)}`
          : ""}
      </p>
      <div className="space-y-1.5">
        {visible.map((item) => (
          <div key={getKey(item)}>{renderItem(item)}</div>
        ))}
      </div>
      {pageCount > 1 ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={safePage === 0}
            onClick={() => goTo(safePage - 1)}
          >
            <ChevronLeft className="size-3.5" />
            Previous
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            Page {safePage + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={safePage >= pageCount - 1}
            onClick={() => goTo(safePage + 1)}
          >
            Next
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

type Tab = "pokemon" | "events" | "players";

type SelectedList = {
  listId: string;
  player: string;
  placing: number | null;
  deck: LimitlessArchetype | null;
  event: Pick<LimitlessTournament, "id" | "name" | "date">;
};

const SECTIONS = [
  { key: "pokemon", label: "Pokémon" },
  { key: "trainer", label: "Trainer" },
  { key: "energy", label: "Energy" },
] as const;

function ordinal(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function formatDate(isoDate: string) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function PokemonIcons({ icons, size = 28 }: { icons: string[]; size?: number }) {
  if (!icons.length) return null;
  return (
    <span className="flex shrink-0 items-center -space-x-1.5">
      {icons.slice(0, 2).map((icon) => (
        <Image
          key={icon}
          src={`https://r2.limitlesstcg.net/pokemon/gen9/${icon}.png`}
          alt=""
          width={size}
          height={size}
          className="[image-rendering:pixelated]"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          unoptimized
        />
      ))}
    </span>
  );
}

function ArchetypeLabel({ deck }: { deck: LimitlessArchetype | null }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <PokemonIcons icons={deck?.icons ?? []} size={24} />
      <span className="truncate">{deck?.name ?? "Unknown deck"}</span>
    </span>
  );
}

function StatusBlock({
  loading,
  error,
  empty,
  emptyText,
}: {
  loading: boolean;
  error: unknown;
  empty: boolean;
  emptyText: string;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading from Limitless…
      </div>
    );
  }
  if (error) {
    return (
      <p className="py-16 text-center text-sm text-destructive">
        {error instanceof Error ? error.message : "Couldn't load tournament data"}
      </p>
    );
  }
  if (empty) {
    return <p className="py-16 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  return null;
}

function ListRow({
  active,
  onClick,
  placing,
  title,
  subtitle,
}: {
  active: boolean;
  onClick: () => void;
  placing: number | null;
  title: React.ReactNode;
  subtitle: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg border bg-background px-3 py-2 text-left transition hover:border-primary/50",
        active && "border-primary bg-primary/5 ring-1 ring-primary/30",
      )}
    >
      <span
        className={cn(
          "flex h-7 min-w-11 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-semibold tabular-nums",
          placing != null && placing <= 8
            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
            : "bg-muted text-muted-foreground",
        )}
      >
        {placing != null ? ordinal(placing) : "—"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
      </span>
    </button>
  );
}

function BackRow({
  label,
  href,
  onBack,
}: {
  label: React.ReactNode;
  href: string;
  onBack: () => void;
}) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back">
        <ArrowLeft className="size-4" />
      </Button>
      <div className="min-w-0 flex-1 truncate text-sm font-semibold">{label}</div>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 text-muted-foreground hover:text-foreground"
        aria-label="Open on Limitless"
        title="Open on Limitless"
      >
        <ExternalLink className="size-3.5" />
      </a>
    </div>
  );
}

function ArchetypeBrowser({
  format,
  selected,
  onSelect,
}: {
  format: DeckFormat;
  selected: SelectedList | null;
  onSelect: (list: SelectedList) => void;
}) {
  const [query, setQuery] = useState("");
  const [archetype, setArchetype] = useState<ArchetypeSummary | null>(null);
  const archetypes = useArchetypes(format);
  const results = useArchetypeResults(format, archetype?.id ?? null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (archetypes.data ?? []).filter(
      (a) =>
        !needle ||
        a.name.toLowerCase().includes(needle) ||
        a.icons.some((icon) => icon.includes(needle)),
    );
  }, [archetypes.data, query]);

  if (archetype) {
    const rows = results.data ?? [];
    return (
      <div>
        <BackRow
          onBack={() => setArchetype(null)}
          href={`${LIMITLESS}/decks/${archetype.id}/results`}
          label={
            <span className="flex items-center gap-2">
              <PokemonIcons icons={archetype.icons} size={24} />
              {archetype.name}
            </span>
          }
        />
        <StatusBlock
          loading={results.isLoading}
          error={results.error}
          empty={rows.length === 0}
          emptyText="No recent official results for this deck."
        />
        <PaginatedList
          items={rows}
          resetKey={`${format}-${archetype.id}`}
          getKey={(row) => `${row.tournament.id}-${row.listId}-${row.player}-${row.placing}`}
          renderItem={(row) => (
            <ListRow
              active={selected?.listId === row.listId}
              placing={row.placing}
              onClick={() =>
                onSelect({
                  listId: row.listId,
                  player: row.player,
                  placing: row.placing,
                  deck: archetype,
                  event: row.tournament,
                })
              }
              title={row.player}
              subtitle={`${row.tournament.name} · ${formatDate(row.tournament.date)}`}
            />
          )}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Search a main Pokémon, e.g. Zoroark…"
          value={query}
          onValueChange={setQuery}
        />
      </div>
      {format === "standard" ? (
        <p className="mb-2 text-xs text-muted-foreground">
          Latest official Standard results from the past month.
        </p>
      ) : null}
      <StatusBlock
        loading={archetypes.isLoading}
        error={archetypes.error}
        empty={filtered.length === 0}
        emptyText={query ? "No decks match that Pokémon." : "No ranked decks found."}
      />
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {filtered.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setArchetype(a)}
            className="group flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-left transition hover:border-primary/50"
          >
            <span className="w-5 shrink-0 text-center text-xs font-semibold text-muted-foreground tabular-nums">
              {a.rank}
            </span>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted/60">
              <PokemonIcons icons={a.icons} size={30} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{a.name}</span>
              <span className="block text-xs text-muted-foreground">
                {(a.share * 100).toFixed(2)}% share · {a.points.toLocaleString()} pts
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

function EventBrowser({
  format,
  selected,
  onSelect,
}: {
  format: DeckFormat;
  selected: SelectedList | null;
  onSelect: (list: SelectedList) => void;
}) {
  const [tournament, setTournament] = useState<LimitlessTournament | null>(null);
  const tournaments = useTournaments(format);
  const standings = useTournamentStandings(tournament?.id ?? null);

  if (tournament) {
    const rows = standings.data ?? [];
    return (
      <div>
        <BackRow
          onBack={() => setTournament(null)}
          href={`${LIMITLESS}/tournaments/${tournament.id}`}
          label={tournament.name}
        />
        <StatusBlock
          loading={standings.isLoading}
          error={standings.error}
          empty={rows.length === 0}
          emptyText="No decklists published for this event yet."
        />
        <PaginatedList
          items={rows}
          resetKey={tournament.id}
          getKey={(row) => `${row.placing}-${row.listId}-${row.player}`}
          renderItem={(row) => (
            <ListRow
              active={selected?.listId === row.listId}
              placing={row.placing}
              onClick={() =>
                onSelect({
                  listId: row.listId,
                  player: row.player,
                  placing: row.placing,
                  deck: row.deck,
                  event: tournament,
                })
              }
              title={<ArchetypeLabel deck={row.deck} />}
              subtitle={row.player}
            />
          )}
        />
      </div>
    );
  }

  const rows = tournaments.data ?? [];
  return (
    <div>
      <StatusBlock
        loading={tournaments.isLoading}
        error={tournaments.error}
        empty={rows.length === 0}
        emptyText="No recent official events found."
      />
      <div className="space-y-1.5">
        {rows.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTournament(t)}
            className="group flex w-full items-center gap-3 rounded-lg border bg-background px-3 py-2 text-left transition hover:border-primary/50"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Trophy className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{t.name}</span>
              <span className="flex items-center gap-2 truncate text-xs text-muted-foreground">
                {formatDate(t.date)}
                <span className="flex items-center gap-1">
                  <Users className="size-3" />
                  {t.players.toLocaleString()}
                </span>
                {t.winner ? <span className="truncate">Won by {t.winner}</span> : null}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

function PlayerBrowser({
  format,
  selected,
  onSelect,
}: {
  format: DeckFormat;
  selected: SelectedList | null;
  onSelect: (list: SelectedList) => void;
}) {
  const [query, setQuery] = useState("");
  const [player, setPlayer] = useState<LimitlessPlayerSummary | null>(null);
  const debouncedQuery = useDebouncedValue(query, 300);
  const players = usePlayers(format, player ? "" : debouncedQuery);
  const results = usePlayerResults(format, player?.id ?? null);

  if (player) {
    const rows = results.data?.results ?? [];
    const name = results.data?.player.name ?? player.name;
    return (
      <div>
        <BackRow
          onBack={() => setPlayer(null)}
          href={`${LIMITLESS}/players/${player.id}/results`}
          label={name}
        />
        <StatusBlock
          loading={results.isLoading}
          error={results.error}
          empty={rows.length === 0}
          emptyText={`No published ${format} lists for this player.`}
        />
        <PaginatedList
          items={rows}
          resetKey={`${format}-${player.id}`}
          getKey={(row) => `${row.tournament.id}-${row.listId}`}
          renderItem={(row) => (
            <ListRow
              active={selected?.listId === row.listId && selected.event.id === row.tournament.id}
              placing={row.placing}
              onClick={() =>
                onSelect({
                  listId: row.listId,
                  player: name,
                  placing: row.placing,
                  deck: row.deck,
                  event: row.tournament,
                })
              }
              title={<ArchetypeLabel deck={row.deck} />}
              subtitle={`${row.tournament.name} · ${formatDate(row.tournament.date)}`}
            />
          )}
        />
      </div>
    );
  }

  const searching = query.trim() !== debouncedQuery.trim();
  const rows = players.data ?? [];
  const needle = debouncedQuery.trim();

  return (
    <div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Search a player, e.g. Tord Reklev…"
          value={query}
          onValueChange={setQuery}
        />
      </div>
      <StatusBlock
        loading={searching || players.isLoading}
        error={players.error}
        empty={!searching && !players.isLoading && rows.length === 0}
        emptyText={
          needle
            ? "No players match that name."
            : format === "expanded"
              ? "Search for a player. Official Expanded rankings aren't published."
              : "No ranked players found."
        }
      />
      <div className="space-y-1.5">
        {!searching && !players.isLoading
          ? rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setPlayer(row)}
                className="group flex w-full items-center gap-3 rounded-lg border bg-background px-3 py-2 text-left transition hover:border-primary/50"
              >
                {row.rank != null ? (
                  <span className="w-5 shrink-0 text-center text-xs font-semibold text-muted-foreground tabular-nums">
                    {row.rank}
                  </span>
                ) : (
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <UserRound className="size-4" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{row.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[
                      row.country,
                      row.points != null ? `${row.points.toLocaleString()} pts` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Official player"}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
              </button>
            ))
          : null}
      </div>
    </div>
  );
}

function ListPreview({
  list,
  format,
  onBack,
  onCreated,
}: {
  list: SelectedList;
  format: DeckFormat;
  onBack: () => void;
  onCreated: (deckId: string) => void;
}) {
  const defaultName = `${list.deck?.name ?? "Tournament deck"} (${list.player})`;
  const [nameDraft, setNameDraft] = useState<{ key: string; value: string } | null>(null);
  const name = nameDraft?.key === list.listId ? nameDraft.value : defaultName;

  const { data, isLoading, error } = useDecklist(list.listId);
  const { data: ownedMap } = useOwnedQuantityMap();
  const createDeck = useCreateDeckFromList();
  const [addToCollection, setAddToCollection] = useState(false);
  const [location, setLocation] = useState<CollectionLocation>(() =>
    typeof window === "undefined" ? "binder" : readSavedLocation(),
  );

  const ownedFor = (entry: LimitlessCardEntry) =>
    Math.max(0, ...candidateCardIds(entry.set, entry.number).map((id) => ownedMap?.get(id) ?? 0));

  const decklist = data?.decklist;
  const all = decklist ? [...decklist.pokemon, ...decklist.trainer, ...decklist.energy] : [];
  const total = all.reduce((sum, e) => sum + e.count, 0);
  const owned = all.reduce((sum, e) => sum + Math.min(e.count, ownedFor(e)), 0);

  function create() {
    if (!decklist) return;
    createDeck.mutate(
      {
        name: name.trim() || defaultName,
        format,
        decklist,
        addToCollection: addToCollection ? { location } : undefined,
      },
      {
        onSuccess: ({ deckId, unresolved, addedToCollection, collectionError }) => {
          if (unresolved.length) {
            toast.warning(
              `Deck created, but ${unresolved.length} card${unresolved.length === 1 ? "" : "s"} couldn't be matched`,
              {
                description: unresolved
                  .map((e) => `${e.count} ${e.name} ${e.set} ${e.number}`)
                  .join(", "),
                duration: 10000,
              },
            );
          } else if (collectionError) {
            toast.warning("Deck created, but the collection couldn't be updated", {
              description: collectionError,
            });
          } else if (addToCollection) {
            toast.success(
              addedToCollection
                ? `Deck created · ${addedToCollection} ${addedToCollection === 1 ? "copy" : "copies"} added to your ${location}`
                : "Deck created · you already own every card",
            );
          } else {
            toast.success("Deck created from tournament list");
          }
          onCreated(deckId);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-2 border-b pb-3">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={onBack}
          aria-label="Back to lists"
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold">
            <ArchetypeLabel deck={list.deck} />
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {list.placing != null ? `${ordinal(list.placing)} · ` : ""}
            {list.player} · {list.event.name}
          </div>
        </div>
        <a
          href={`${LIMITLESS}/decks/list/${list.listId}`}
          target="_blank"
          rel="noreferrer"
          className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Open list on Limitless"
          title="Open list on Limitless"
        >
          <ExternalLink className="size-3.5" />
        </a>
        {total ? (
          <Badge variant="secondary" className="shrink-0 tabular-nums">
            {total} cards
          </Badge>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-3">
        <StatusBlock loading={isLoading} error={error} empty={!isLoading && !error && !total} emptyText="This list is empty." />
        {decklist && total ? (
          <>
            <div className="mb-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  You own {owned} of {total}
                </span>
                <span className="text-muted-foreground">
                  Missing cards stay greyed out in the builder
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${(owned / total) * 100}%` }}
                />
              </div>
            </div>

            {SECTIONS.map(({ key, label }) => {
              const entries = decklist[key];
              if (!entries.length) return null;
              const count = entries.reduce((sum, e) => sum + e.count, 0);
              return (
                <div key={key} className="mb-3">
                  <div className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {label} · {count}
                  </div>
                  <ul className="divide-y rounded-lg border bg-background">
                    {entries.map((entry) => {
                      const have = ownedFor(entry);
                      const short = have < entry.count;
                      return (
                        <li
                          key={`${entry.set}-${entry.number}-${entry.name}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 text-sm"
                        >
                          <span className="w-5 shrink-0 text-right font-semibold tabular-nums">
                            {entry.count}
                          </span>
                          <span
                            className={cn(
                              "relative h-10 w-7 shrink-0 overflow-hidden rounded-sm bg-muted",
                              short && "opacity-55 grayscale",
                            )}
                          >
                            {entry.image ? (
                              <Image
                                src={entry.image}
                                alt=""
                                fill
                                sizes="28px"
                                className="object-cover"
                                unoptimized
                              />
                            ) : null}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {entry.set} {entry.number}
                          </span>
                          <span
                            className={cn(
                              "w-9 shrink-0 text-right text-[11px] tabular-nums",
                              have >= entry.count ? "text-emerald-600" : "text-muted-foreground",
                            )}
                            title="Owned (this printing)"
                          >
                            {Math.min(have, entry.count)}/{entry.count}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-t pt-3">
        <AddMissingCopiesField
          checked={addToCollection}
          onCheckedChange={setAddToCollection}
          location={location}
          onLocationChange={setLocation}
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={name}
            onValueChange={(value) => setNameDraft({ key: list.listId, value })}
            placeholder="Deck name"
            aria-label="Deck name"
          />
          <Button
            onClick={create}
            disabled={!decklist || !total || createDeck.isPending}
            className="shrink-0"
          >
            {createDeck.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {createDeck.isPending ? "Matching cards…" : "Create deck"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export const TOURNAMENT_LIST_DESCRIPTION =
  "Lists from official events: Regionals, Internationals, Special Events and Worlds.";

/** Archetype/event browser plus list preview, without the dialog chrome. */
export function TournamentListPanel({
  defaultFormat = "standard",
  onCreated,
  className,
}: {
  defaultFormat?: DeckFormat;
  /** Called after the deck is created, before navigating to it. */
  onCreated?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [format, setFormat] = useState<DeckFormat>(defaultFormat);
  const [tab, setTab] = useState<Tab>("pokemon");
  const [selected, setSelected] = useState<SelectedList | null>(null);

  return (
        <div
          className={cn(
            "grid min-h-0 flex-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]",
            className,
          )}
        >
          <section className={cn("flex min-h-0 flex-col", selected && "hidden md:flex")}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap rounded-lg bg-muted p-0.5">
                {(
                  [
                    ["pokemon", "By Pokémon"],
                    ["events", "Official events"],
                    ["players", "By player"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTab(value)}
                    className={cn(
                      "rounded-md px-3 py-1 text-sm font-medium transition",
                      tab === value
                        ? "bg-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="ml-auto inline-flex rounded-lg border p-0.5">
                {(["standard", "expanded"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setFormat(value);
                      setSelected(null);
                    }}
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
            </div>
            {format === "expanded" ? (
              <p className="mb-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                Official Expanded events are rare, so these results can be several years old.
              </p>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {tab === "pokemon" ? (
                <ArchetypeBrowser
                  key={`pokemon-${format}`}
                  format={format}
                  selected={selected}
                  onSelect={setSelected}
                />
              ) : tab === "events" ? (
                <EventBrowser
                  key={`events-${format}`}
                  format={format}
                  selected={selected}
                  onSelect={setSelected}
                />
              ) : (
                <PlayerBrowser
                  key={`players-${format}`}
                  format={format}
                  selected={selected}
                  onSelect={setSelected}
                />
              )}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Data from{" "}
              <a
                href={LIMITLESS}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                Limitless
              </a>
              . Official Play! Pokémon events.
            </p>
          </section>

          <section
            className={cn(
              "min-h-0 flex-col rounded-xl border bg-muted/20 p-3",
              selected ? "flex" : "hidden md:flex",
            )}
          >
            {selected ? (
              <ListPreview
                key={selected.listId}
                list={selected}
                format={format}
                onBack={() => setSelected(null)}
                onCreated={(deckId) => {
                  onCreated?.();
                  router.push(`/decks/${deckId}`);
                }}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-muted-foreground">
                <Trophy className="mb-2 size-6 text-muted-foreground/60" />
                Choose a list to preview it here.
              </div>
            )}
          </section>
        </div>
  );
}

export function TournamentListDialog({
  open,
  onOpenChange,
  defaultFormat = "standard",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultFormat?: DeckFormat;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[88vh] flex-col gap-3 overflow-hidden sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Start from a tournament list</DialogTitle>
          <DialogDescription>{TOURNAMENT_LIST_DESCRIPTION}</DialogDescription>
        </DialogHeader>
        <TournamentListPanel defaultFormat={defaultFormat} onCreated={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
