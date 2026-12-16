"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Eye,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
} from "lucide-react";

import { BinderCover, VisibilityBadge } from "@/components/binders/binder-bits";
import { CreateBinderDialog } from "@/components/binders/create-binder-dialog";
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
import { useBinders, useDeleteBinder } from "@/hooks/use-binders";
import { shareBinder } from "@/lib/binders/share";
import type { BinderSummary, BinderVisibility } from "@/lib/types/database";
import { cn } from "@/lib/utils";

type SortKey = "updated" | "name" | "cards";

const SORT_LABELS: Record<SortKey, string> = {
  updated: "Recently updated",
  name: "Name",
  cards: "Card count",
};

const VISIBILITY_FILTER_LABELS: Record<BinderVisibility | "all", string> = {
  all: "All visibility",
  private: "Private",
  unlisted: "Unlisted",
  public: "Public",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const VISIBILITY_PILLS: { id: BinderVisibility | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "private", label: "Private" },
  { id: "unlisted", label: "Unlisted" },
  { id: "public", label: "Public" },
];

function VisibilityPillToggle({
  value,
  onChange,
  className,
}: {
  value: BinderVisibility | "all";
  onChange: (value: BinderVisibility | "all") => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full rounded-lg border bg-background p-0.5 text-xs",
        className,
      )}
    >
      {VISIBILITY_PILLS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            "shrink-0 rounded-md px-2 py-1.5 font-medium transition-colors sm:px-2.5",
            value === opt.id
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function BinderListViewToggle({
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

export function BindersDashboard() {
  const { data: binders, isLoading, error } = useBinders();
  const remove = useDeleteBinder();
  const [createOpen, setCreateOpen] = useState(false);
  const [q, setQ] = useState("");
  const [visibility, setVisibility] = useState<BinderVisibility | "all">("all");
  const [sort, setSort] = useState<SortKey>("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [pendingDelete, setPendingDelete] = useState<BinderSummary | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = (binders ?? []).filter((b) => {
      if (visibility !== "all" && b.visibility !== visibility) return false;
      if (!needle) return true;
      return (
        b.name.toLowerCase().includes(needle) ||
        (b.description ?? "").toLowerCase().includes(needle)
      );
    });
    return rows.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "cards") return b.card_count - a.card_count;
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [binders, q, visibility, sort]);

  const hasBinders = (binders?.length ?? 0) > 0;

  const sortSelect = (
    <Select
      value={sort}
      onValueChange={(v) => setSort((v ?? "updated") as SortKey)}
    >
      <SelectTrigger
        className="h-10 w-full min-w-0 sm:h-8 sm:w-[11.25rem]"
        aria-label="Sort binders"
      >
        <SelectValue>{(v: SortKey) => SORT_LABELS[v]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(SORT_LABELS) as SortKey[]).map((id) => (
          <SelectItem key={id} value={id}>
            {SORT_LABELS[id]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const visibilitySelect = (
    <Select
      value={visibility}
      onValueChange={(v) =>
        setVisibility((v ?? "all") as BinderVisibility | "all")
      }
    >
      <SelectTrigger className="w-[10.5rem]" aria-label="Visibility">
        <SelectValue>
          {(v: BinderVisibility | "all") => VISIBILITY_FILTER_LABELS[v]}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(VISIBILITY_FILTER_LABELS) as (BinderVisibility | "all")[]).map(
          (id) => (
            <SelectItem key={id} value={id}>
              {VISIBILITY_FILTER_LABELS[id]}
            </SelectItem>
          ),
        )}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <header className="-mx-4 border-b bg-card sm:mx-0 sm:border-0 sm:bg-transparent">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:items-end sm:px-0 sm:py-0">
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight sm:text-2xl">
              Binders
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-sm">
              Organize, showcase, and share your Pokémon collections.
            </p>
          </div>
          <Button
            onClick={() => setCreateOpen(true)}
            className="hidden shrink-0 sm:inline-flex"
          >
            <Plus className="size-4" />
            Create binder
          </Button>
        </div>

        {hasBinders ? (
          <>
            <div className="border-t px-4 py-2 sm:hidden">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-10 rounded-xl pl-9"
                  placeholder="Search binders…"
                  value={q}
                  onValueChange={setQ}
                  aria-label="Search binders"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 border-t px-4 py-2 sm:hidden">
              <div className="min-w-0 flex-1">{sortSelect}</div>
              <BinderListViewToggle value={view} onChange={setView} />
            </div>

            <div className="flex items-center justify-between gap-2 border-t px-4 py-2 sm:hidden">
              <div className="min-w-0 overflow-x-auto">
                <VisibilityPillToggle value={visibility} onChange={setVisibility} />
              </div>
            </div>

            <div className="hidden items-center gap-2 py-4 sm:flex">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search binders…"
                  value={q}
                  onValueChange={setQ}
                  aria-label="Search binders"
                />
              </div>
              {visibilitySelect}
              {sortSelect}
              <BinderListViewToggle value={view} onChange={setView} />
            </div>
          </>
        ) : null}
      </header>

      {!createOpen ? (
        <Button
          type="button"
          size="icon-lg"
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-lg sm:hidden"
          aria-label="Create binder"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-6" />
        </Button>
      ) : null}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading binders…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center text-sm">
          <p className="font-medium text-destructive">Couldn&apos;t load binders</p>
          <p className="mt-1 text-muted-foreground">{error.message}</p>
        </div>
      ) : !hasBinders ? (
        <EmptyState onCreate={() => setCreateOpen(true)} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-14 text-center">
          <p className="font-medium">No binders match</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try a different search or visibility filter.
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 [&>*]:min-w-0">
          {filtered.map((binder) => (
            <BinderGridCard
              key={binder.id}
              binder={binder}
              onDelete={() => setPendingDelete(binder)}
            />
          ))}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {filtered.map((binder) => (
            <BinderListRow
              key={binder.id}
              binder={binder}
              onDelete={() => setPendingDelete(binder)}
            />
          ))}
        </div>
      )}

      <CreateBinderDialog open={createOpen} onOpenChange={setCreateOpen} />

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
              The binder and its pages are removed. Cards stay in your
              collection.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDelete) remove.mutate(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              <Trash2 className="size-4" />
              Delete binder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BinderActions({
  binder,
  onDelete,
}: {
  binder: BinderSummary;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label="Binder actions">
            <MoreHorizontal className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem render={<Link href={`/binders/${binder.id}/edit`} />}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href={`/binders/${binder.id}`} />}>
          <Eye />
          View
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => shareBinder(binder)}>
          <Share2 />
          Share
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

function BinderStats({
  binder,
  className,
}: {
  binder: BinderSummary;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:gap-3",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <Layers className="size-3.5 shrink-0" />
        <span className="tabular-nums">
          {binder.card_count} {binder.card_count === 1 ? "card" : "cards"}
        </span>
      </span>
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <BookOpen className="size-3.5 shrink-0" />
        <span className="tabular-nums">
          {binder.page_count} {binder.page_count === 1 ? "page" : "pages"}
        </span>
      </span>
    </div>
  );
}

function BinderGridCard({
  binder,
  onDelete,
}: {
  binder: BinderSummary;
  onDelete: () => void;
}) {
  return (
    <div className="group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition hover:border-primary/40 hover:shadow-md">
      <Link
        href={`/binders/${binder.id}/edit`}
        className="relative block aspect-[4/3] overflow-hidden rounded-t-xl bg-muted"
      >
        <BinderCover
          src={binder.cover_image_url}
          name={binder.name}
          className="absolute inset-0 rounded-none shadow-none ring-0 transition duration-300 group-hover:scale-[1.03]"
          sizes="(max-width: 640px) 50vw, 320px"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-14 bg-linear-to-b from-black/30 to-transparent" />
        <VisibilityBadge
          visibility={binder.visibility}
          className="absolute top-2 left-2 z-[2] max-w-[calc(100%-0.75rem)] shadow-sm ring-1 ring-black/10"
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-1">
          <Link href={`/binders/${binder.id}/edit`} className="min-w-0 flex-1">
            <h3 className="truncate font-semibold leading-snug">{binder.name}</h3>
          </Link>
          <div
            className="-mt-0.5 -mr-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <BinderActions binder={binder} onDelete={onDelete} />
          </div>
        </div>
        {binder.description ? (
          <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">
            {binder.description}
          </p>
        ) : null}
        <div className="mt-auto space-y-1 pt-0.5">
          <BinderStats binder={binder} />
          <p className="text-[11px] leading-none text-muted-foreground">
            Updated {formatDate(binder.updated_at)}
          </p>
        </div>
      </div>
    </div>
  );
}

function BinderListRow({
  binder,
  onDelete,
}: {
  binder: BinderSummary;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Link href={`/binders/${binder.id}/edit`} className="shrink-0">
        <BinderCover src={binder.cover_image_url} name={binder.name} className="h-14 w-10" sizes="40px" />
      </Link>
      <Link href={`/binders/${binder.id}/edit`} className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{binder.name}</span>
          <VisibilityBadge visibility={binder.visibility} />
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {binder.description || "No description"}
        </p>
      </Link>
      <div className="hidden sm:block">
        <BinderStats binder={binder} />
      </div>
      <span className="hidden w-24 text-right text-xs text-muted-foreground md:block">
        {formatDate(binder.updated_at)}
      </span>
      <BinderActions binder={binder} onDelete={onDelete} />
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card px-6 py-16 text-center">
      <div className="mx-auto mb-6 grid w-40 grid-cols-3 gap-1.5 rounded-xl border bg-muted/40 p-2 shadow-inner">
        {Array.from({ length: 9 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "aspect-[245/342] rounded-[3px] border border-dashed border-border bg-background",
              i === 4 && "border-solid border-primary/50 bg-primary/10",
            )}
          />
        ))}
      </div>
      <h2 className="text-lg font-semibold">Start your first binder</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Arrange cards you own into pages, like a real album. Keep it private,
        or share a link to show it off.
      </p>
      <Button className="mt-6" onClick={onCreate}>
        <Plus className="size-4" />
        Create Your First Binder
      </Button>
    </div>
  );
}
