"use client";

import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  ImageIcon,
  LayoutGrid,
  Library,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { BinderCardDetails } from "@/components/binders/binder-card-details";
import {
  BinderCardLibrary,
  type CardAvailability,
  type LibraryDragData,
} from "@/components/binders/binder-card-library";
import { BinderCover } from "@/components/binders/binder-bits";
import { BinderPageFrame, SleevePocket } from "@/components/binders/binder-page";
import { BinderPagesPanel } from "@/components/binders/binder-pages-panel";
import { CoverPickerDialog } from "@/components/binders/cover-picker-dialog";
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
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  useBinder,
  useBinderCardUsage,
  useDeleteBinder,
  useSaveBinder,
} from "@/hooks/use-binders";
import { useOwnedQuantityMap } from "@/hooks/use-collection";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import {
  BINDER_LAYOUTS,
  VISIBILITY_OPTIONS,
  binderToDraft,
  draftCardCounts,
  draftToPayload,
  draftTotalCards,
  draftTotalSlots,
  emptyPage,
  type BinderDraft,
  type DraftSlot,
} from "@/lib/binders/draft";
import { draftReducer } from "@/lib/binders/draft-reducer";
import { shareBinder } from "@/lib/binders/share";
import type {
  BinderVisibility,
  BinderWithPages,
  CardWithSet,
} from "@/lib/types/database";
import { cn } from "@/lib/utils";

type SlotDragData = { kind: "slot"; index: number; card: CardWithSet | null };
type DragData = LibraryDragData | SlotDragData;

function snapshot(draft: BinderDraft) {
  return JSON.stringify(draftToPayload(draft));
}

// Prefer the slot under the pointer; fall back to overlap for touch/keyboard.
const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

export function BinderEditor({
  binderId,
  userId,
}: {
  binderId: string;
  userId: string;
}) {
  const { data: binder, isLoading, error } = useBinder(binderId);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Opening binder…
      </div>
    );
  }

  if (error || !binder || binder.user_id !== userId) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="font-medium">
          {error ? "Couldn't load this binder" : "Binder not found"}
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {error?.message ??
            "It may have been deleted, or it belongs to someone else."}
        </p>
        <Button variant="outline" render={<Link href="/binders">Back to binders</Link>} />
      </div>
    );
  }

  return <BinderEditorWorkspace binder={binder} />;
}

function BinderEditorWorkspace({ binder }: { binder: BinderWithPages }) {
  const router = useRouter();
  const { data: ownedMap } = useOwnedQuantityMap();
  const { data: usage } = useBinderCardUsage(binder.id);
  const save = useSaveBinder(binder.id);
  const removeBinder = useDeleteBinder();

  const [draftState, dispatch] = useReducer(draftReducer, binder, binderToDraft);
  const draft = draftState!;
  const [savedSnapshot, setSavedSnapshot] = useState(() => snapshot(draft));
  const [everSaved, setEverSaved] = useState(binder.status === "published");
  const [pageIndexRaw, setPageIndex] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [activeCard, setActiveCard] = useState<CardWithSet | null>(null);

  const pageIndex = Math.min(pageIndexRaw, draft.pages.length - 1);
  const page = draft.pages[pageIndex];
  const layout = BINDER_LAYOUTS[page.layout];
  const dirty = snapshot(draft) !== savedSnapshot;

  useUnsavedChangesGuard(dirty);

  const draftCounts = useMemo(() => draftCardCounts(draft), [draft]);
  const totalCards = draftTotalCards(draft);
  const totalSlots = draftTotalSlots(draft);

  const availabilityFor = useCallback(
    (cardId: string): CardAvailability => {
      const owned = ownedMap?.get(cardId) ?? 0;
      const placed = (usage?.get(cardId) ?? 0) + (draftCounts.get(cardId) ?? 0);
      return { owned, placed, available: Math.max(owned - placed, 0) };
    },
    [ownedMap, usage, draftCounts],
  );

  const overCapacity = useMemo(() => {
    const over = new Set<string>();
    if (!ownedMap || !usage) return over;
    for (const cardId of draftCounts.keys()) {
      const { owned, placed } = availabilityFor(cardId);
      if (placed > owned) over.add(cardId);
    }
    return over;
  }, [ownedMap, usage, draftCounts, availabilityFor]);

  const goToPage = useCallback((index: number) => {
    setPageIndex(index);
    setSelectedSlot(null);
  }, []);

  function placeCard(pageIdx: number, slotIdx: number, card: CardWithSet) {
    const existing = draft.pages[pageIdx]?.slots[slotIdx];
    if (existing?.cardId === card.id) return true;
    const { available, owned } = availabilityFor(card.id);
    if (available <= 0) {
      toast.error(
        owned === 0
          ? `You don't own ${card.name}`
          : `All ${owned} ${owned === 1 ? "copy" : "copies"} of ${card.name} are already in binders`,
      );
      return false;
    }
    const slot: DraftSlot = { cardId: card.id, availability: "showcase", card };
    dispatch({ type: "placeCard", pageIndex: pageIdx, slotIndex: slotIdx, slot });
    return true;
  }

  function pickFromLibrary(card: CardWithSet) {
    const slots = page.slots;
    let target =
      selectedSlot !== null && !slots[selectedSlot] ? selectedSlot : slots.findIndex((s) => !s);
    let targetPage = pageIndex;

    if (target < 0) {
      targetPage = draft.pages.findIndex((p, i) => i > pageIndex && p.slots.some((s) => !s));
      if (targetPage >= 0) {
        target = draft.pages[targetPage].slots.findIndex((s) => !s);
      } else {
        if (availabilityFor(card.id).available <= 0) {
          placeCard(pageIndex, 0, card);
          return;
        }
        const fresh = emptyPage(page.layout);
        fresh.slots[0] = { cardId: card.id, availability: "showcase", card };
        dispatch({ type: "addPage", page: fresh });
        goToPage(draft.pages.length);
        toast.message("Page full, so a new page was added");
        return;
      }
    }

    if (placeCard(targetPage, target, card)) {
      if (targetPage !== pageIndex) goToPage(targetPage);
      setSelectedSlot(null);
    }
  }

  function clearSlot(index: number) {
    dispatch({ type: "clearSlot", pageIndex, slotIndex: index });
    if (selectedSlot === index) setSelectedSlot(null);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  function handleDragStart({ active }: DragStartEvent) {
    const data = active.data.current as DragData | undefined;
    setActiveCard(data?.card ?? null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveCard(null);
    const from = active.data.current as DragData | undefined;
    const to = over?.data.current as { kind: string; index?: number } | undefined;
    if (!from || !to) return;

    if (from.kind === "library" && to.kind === "slot" && to.index !== undefined) {
      if (placeCard(pageIndex, to.index, from.card)) setSelectedSlot(null);
    } else if (from.kind === "slot" && to.kind === "slot" && to.index !== undefined) {
      if (from.index !== to.index) {
        dispatch({ type: "swapSlots", pageIndex, from: from.index, to: to.index });
        if (selectedSlot === from.index) setSelectedSlot(to.index);
      }
    } else if (from.kind === "slot" && to.kind === "library") {
      clearSlot(from.index);
    }
  }

  const handleSave = useCallback(async () => {
    if (!draft.name.trim()) {
      toast.error("Binder name is required");
      return;
    }
    if (overCapacity.size > 0) {
      toast.error("Some cards exceed the copies you own. Remove them before saving.");
      return;
    }
    const snap = snapshot(draft);
    try {
      await save.mutateAsync(draft);
      setSavedSnapshot(snap);
      setEverSaved(true);
      toast.success("Binder saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save binder");
    }
  }, [draft, overCapacity, save]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty && !save.isPending) void handleSave();
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing =
        target?.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu]") !== null;
      if (typing) return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedSlot !== null) {
        if (page.slots[selectedSlot]) {
          event.preventDefault();
          dispatch({ type: "clearSlot", pageIndex, slotIndex: selectedSlot });
          setSelectedSlot(null);
        }
      } else if (event.key === "ArrowRight" && pageIndex < draft.pages.length - 1) {
        goToPage(pageIndex + 1);
      } else if (event.key === "ArrowLeft" && pageIndex > 0) {
        goToPage(pageIndex - 1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, save.isPending, handleSave, selectedSlot, page, pageIndex, draft.pages.length, goToPage]);

  function addPage() {
    dispatch({ type: "addPage", page: emptyPage(page.layout) });
    goToPage(draft.pages.length);
  }

  function deletePage(pageId: string) {
    const index = draft.pages.findIndex((p) => p.id === pageId);
    dispatch({ type: "deletePage", pageId });
    if (index <= pageIndex) goToPage(Math.max(pageIndex - 1, 0));
  }

  function movePage(from: number, to: number) {
    dispatch({ type: "movePage", from, to });
    if (from === pageIndex) setPageIndex(to);
    else if (from < pageIndex && to >= pageIndex) setPageIndex(pageIndex - 1);
    else if (from > pageIndex && to <= pageIndex) setPageIndex(pageIndex + 1);
  }

  function discardChanges() {
    dispatch({ type: "init", draft: binderToDraft(binder) });
    setSavedSnapshot(snapshot(binderToDraft(binder)));
    goToPage(0);
  }

  const selected = selectedSlot !== null ? page.slots[selectedSlot] : null;

  const statusBadge = dirty ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
      <span className="size-1.5 rounded-full bg-amber-500" />
      Unsaved changes
    </span>
  ) : everSaved ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
      <span className="size-1.5 rounded-full bg-emerald-500" />
      Saved
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      <span className="size-1.5 rounded-full bg-muted-foreground/60" />
      Draft
    </span>
  );

  const infoPanel = (
    <BinderInfoPanel
      draft={draft}
      onChangeCover={() => setCoverOpen(true)}
      onMeta={(patch) => dispatch({ type: "setMeta", patch })}
    />
  );

  const pagesPanel = (
    <BinderPagesPanel
      pages={draft.pages}
      currentIndex={pageIndex}
      onSelect={(i) => {
        goToPage(i);
        setPagesOpen(false);
      }}
      onAdd={addPage}
      onDelete={deletePage}
      onRename={(pageId, name) => dispatch({ type: "renamePage", pageId, name })}
      onMove={movePage}
    />
  );

  function rightPanel(variant: "desktop" | "sheet") {
    if (selected?.card) {
      return (
        <BinderCardDetails
          card={selected.card}
          availability={selected.availability}
          ownedQty={availabilityFor(selected.cardId).owned}
          onClose={() => setSelectedSlot(null)}
          onAvailabilityChange={(value) =>
            dispatch({
              type: "setAvailability",
              pageIndex,
              slotIndex: selectedSlot!,
              availability: value,
            })
          }
          onSetCover={() =>
            dispatch({
              type: "setMeta",
              patch: { coverImageUrl: selected.card!.image_large ?? selected.card!.image_small },
            })
          }
          onRemove={() => clearSlot(selectedSlot!)}
        />
      );
    }
    return (
      <BinderCardLibrary
        variant={variant}
        availabilityFor={availabilityFor}
        onPick={pickFromLibrary}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Button
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          render={
            <Link href="/binders" aria-label="Back to binders">
              <ArrowLeft className="size-4" />
            </Link>
          }
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold sm:text-lg">Edit Binder</h1>
            {statusBadge}
          </div>
          <p className="truncate text-xs text-muted-foreground">{draft.name || "Untitled binder"}</p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="hidden text-xs tabular-nums text-muted-foreground md:inline">
            <span className="font-semibold text-foreground">{totalCards}</span> / {totalSlots} cards
          </span>
          {overCapacity.size > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
              <AlertTriangle className="size-3" />
              {overCapacity.size} over owned
            </span>
          ) : null}
          <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => setCoverOpen(true)}>
            <ImageIcon />
            Change Cover
          </Button>
          <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={addPage}>
            <Plus />
            Add Page
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="icon-sm" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem className="sm:hidden" onClick={() => setCoverOpen(true)}>
                <ImageIcon />
                Change cover
              </DropdownMenuItem>
              <DropdownMenuItem className="sm:hidden" onClick={addPage}>
                <Plus />
                Add page
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/binders/${binder.id}`} />}>
                <Eye />
                View binder
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => shareBinder({ id: binder.id, visibility: draft.visibility })}>
                <Share2 />
                Copy share link
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!dirty} onClick={discardChanges}>
                <RotateCcw />
                Discard changes
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 />
                Delete binder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" onClick={handleSave} disabled={!dirty || save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Save Changes
          </Button>
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveCard(null)}
      >
        <div className="grid min-h-0 flex-1 lg:grid-cols-[272px_minmax(0,1fr)_340px]">
          {/* Left: binder info + pages */}
          <aside className="hidden min-h-0 flex-col border-r bg-card lg:flex">
            {infoPanel}
            {pagesPanel}
          </aside>

          {/* Center: binder page */}
          <section className="flex min-h-0 flex-col overflow-y-auto">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 pt-3 sm:px-5">
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={pageIndex === 0}
                  onClick={() => goToPage(pageIndex - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft />
                </Button>
                <Select value={String(pageIndex)} onValueChange={(v) => v !== null && goToPage(Number(v))}>
                  <SelectTrigger size="sm" className="w-auto min-w-32 bg-card">
                    <SelectValue>
                      {(v: string) => `Page ${Number(v) + 1} of ${draft.pages.length}`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {draft.pages.map((p, i) => (
                      <SelectItem key={p.id} value={String(i)}>
                        {p.name || `Page ${i + 1}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={pageIndex >= draft.pages.length - 1}
                  onClick={() => goToPage(pageIndex + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight />
                </Button>
              </div>

              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setPagesOpen(true)}>
                  <Pencil />
                  Details
                </Button>
                <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setLibraryOpen(true)}>
                  <Library />
                  Library
                </Button>
                <Select value={page.layout} onValueChange={() => undefined}>
                  <SelectTrigger size="sm" className="w-auto bg-card" aria-label="Page layout">
                    <LayoutGrid className="size-3.5 text-muted-foreground" />
                    <SelectValue>{() => `Layout: ${layout.label}`}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="end">
                    {Object.entries(BINDER_LAYOUTS).map(([id, l]) => (
                      <SelectItem key={id} value={id}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-1 items-start justify-center p-3 sm:p-5">
              <div
                className="w-full"
                style={{ maxWidth: "min(660px, max(320px, calc((100svh - 210px) * 0.74)))" }}
              >
                <BinderPageFrame layout={page.layout}>
                  {page.slots.map((slot, index) => (
                    <EditorSlot
                      key={`${page.id}-${index}`}
                      index={index}
                      slot={slot}
                      selected={selectedSlot === index}
                      overCapacity={slot ? overCapacity.has(slot.cardId) : false}
                      onSelect={() => {
                        setSelectedSlot(selectedSlot === index ? null : index);
                        if (!slot && window.matchMedia("(max-width: 1023px)").matches) {
                          setLibraryOpen(true);
                        }
                      }}
                      onRemove={() => clearSlot(index)}
                    />
                  ))}
                </BinderPageFrame>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  {page.name || `Page ${pageIndex + 1}`} · {page.slots.filter(Boolean).length} of {page.slots.length} slots filled
                </p>
              </div>
            </div>
          </section>

          {/* Right: library / details */}
          <aside className="hidden min-h-0 flex-col border-l bg-card lg:flex">{rightPanel("desktop")}</aside>
        </div>

        <Sheet open={libraryOpen} onOpenChange={setLibraryOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-sm" showCloseButton={false}>
            <SheetTitle className="sr-only">Card library</SheetTitle>
            <div className="flex justify-end border-b px-2 py-1.5">
              <Button variant="ghost" size="icon-sm" onClick={() => setLibraryOpen(false)} aria-label="Close library">
                <X />
              </Button>
            </div>
            <div className="min-h-0 flex-1">{rightPanel("sheet")}</div>
          </SheetContent>
        </Sheet>

        <DragOverlay dropAnimation={null}>
          {activeCard ? (
            <div className="w-24 rotate-3 cursor-grabbing drop-shadow-xl sm:w-28">
              <SleevePocket card={activeCard} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <Sheet open={pagesOpen} onOpenChange={setPagesOpen}>
        <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-xs">
          <SheetTitle className="sr-only">Binder details and pages</SheetTitle>
          <div className="flex min-h-0 flex-1 flex-col pt-8">
            {infoPanel}
            {pagesPanel}
          </div>
        </SheetContent>
      </Sheet>

      <CoverPickerDialog
        open={coverOpen}
        onOpenChange={setCoverOpen}
        value={draft.coverImageUrl}
        onSelect={(url) => dispatch({ type: "setMeta", patch: { coverImageUrl: url } })}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{binder.name}”?</DialogTitle>
            <DialogDescription>
              The binder and its pages are removed. Cards stay in your collection.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={removeBinder.isPending}
              onClick={async () => {
                await removeBinder.mutateAsync(binder.id);
                router.push("/binders");
              }}
            >
              <Trash2 />
              Delete binder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BinderInfoPanel({
  draft,
  onChangeCover,
  onMeta,
}: {
  draft: BinderDraft;
  onChangeCover: () => void;
  onMeta: (patch: {
    name?: string;
    description?: string;
    visibility?: BinderVisibility;
  }) => void;
}) {
  return (
    <div className="shrink-0 space-y-3 border-b p-3">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onChangeCover}
          className="group relative shrink-0"
          aria-label="Change cover"
        >
          <BinderCover src={draft.coverImageUrl} name={draft.name} className="h-[104px] w-[74px]" sizes="80px" />
          <span className="absolute right-1 bottom-1 flex size-6 items-center justify-center rounded-full bg-background/95 text-foreground shadow transition group-hover:scale-110">
            <Pencil className="size-3" />
          </span>
        </button>
        <div className="min-w-0 flex-1 space-y-2">
          <Input
            aria-label="Binder name"
            className="h-8 font-semibold"
            maxLength={80}
            value={draft.name}
            onValueChange={(name) => onMeta({ name })}
          />
          <Select
            value={draft.visibility}
            onValueChange={(v) => v && onMeta({ visibility: v as BinderVisibility })}
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue>
                {(v: BinderVisibility) => VISIBILITY_OPTIONS.find((o) => o.id === v)?.label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {VISIBILITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  <div>
                    <div>{opt.label}</div>
                    <div className="text-[11px] text-muted-foreground">{opt.hint}</div>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Textarea
        aria-label="Binder description"
        className="min-h-14 resize-none text-xs"
        maxLength={280}
        placeholder="Add a description…"
        value={draft.description}
        onChange={(e) => onMeta({ description: e.target.value })}
      />
    </div>
  );
}

function EditorSlot({
  index,
  slot,
  selected,
  overCapacity,
  onSelect,
  onRemove,
}: {
  index: number;
  slot: DraftSlot | null;
  selected: boolean;
  overCapacity: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const drop = useDroppable({ id: `slot-${index}`, data: { kind: "slot", index } });
  const drag = useDraggable({
    id: `slot-card-${index}`,
    data: { kind: "slot", index, card: slot?.card ?? null } satisfies SlotDragData,
    disabled: !slot,
  });

  return (
    <div
      ref={(node) => {
        drop.setNodeRef(node);
        drag.setNodeRef(node);
      }}
      className="group relative"
    >
      <button
        type="button"
        {...drag.listeners}
        {...drag.attributes}
        onClick={onSelect}
        aria-label={slot?.card ? `${slot.card.name}, slot ${index + 1}` : `Empty slot ${index + 1}`}
        aria-pressed={selected}
        className={cn(
          "block w-full touch-none rounded-[7px] outline-none focus-visible:ring-2 focus-visible:ring-ring",
          slot ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        )}
      >
        <SleevePocket
          card={slot?.card}
          selected={selected}
          highlighted={drop.isOver}
          dimmed={drag.isDragging}
          className={cn(!slot && "transition-colors group-hover:border-primary/50 group-hover:bg-white/70")}
        />
      </button>
      {slot ? (
        <>
          <button
            type="button"
            onClick={onRemove}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute -top-1.5 -right-1.5 z-10 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground opacity-0 shadow transition group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100"
            aria-label="Remove from binder"
          >
            <X className="size-3" />
          </button>
          {slot.availability !== "showcase" ? (
            <span
              className={cn(
                "pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white shadow",
                slot.availability === "trade" ? "bg-emerald-600" : "bg-sky-600",
              )}
            >
              {slot.availability === "trade" ? "Trade" : "Sale"}
            </span>
          ) : null}
          {overCapacity ? (
            <span
              className="pointer-events-none absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full bg-destructive text-white shadow"
              title="More copies placed than you own"
            >
              <AlertTriangle className="size-3" />
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
