"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Layers,
  Maximize2,
  Minimize2,
  Pencil,
  Share2,
  User,
} from "lucide-react";

import { BinderCardDetails } from "@/components/binders/binder-card-details";
import { BinderCover, VisibilityBadge, VisibilityIcon } from "@/components/binders/binder-bits";
import { BinderPageFrame, SleevePocket } from "@/components/binders/binder-page";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { binderStats, binderToDraft } from "@/lib/binders/draft";
import { shareBinder } from "@/lib/binders/share";
import type { BinderWithPages } from "@/lib/types/database";
import { cn } from "@/lib/utils";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BinderViewer({
  binder,
  isOwner,
}: {
  binder: BinderWithPages;
  isOwner: boolean;
}) {
  const pages = useMemo(() => binderToDraft(binder).pages, [binder]);
  const { cardCount, pageCount } = binderStats(binder);
  const [pageIndex, setPageIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);

  const page = pages[pageIndex];
  const selected = selectedSlot !== null ? page.slots[selectedSlot] : null;
  const ownerName = binder.owner_display_name ?? "Collector";

  const goTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= pages.length) return;
      setDirection(index > pageIndex ? 1 : -1);
      setPageIndex(index);
      setSelectedSlot(null);
    },
    [pageIndex, pages.length],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [role=listbox], [role=menu]")) return;
      if (event.key === "ArrowRight") goTo(pageIndex + 1);
      if (event.key === "ArrowLeft") goTo(pageIndex - 1);
      if (event.key === "Escape") setSelectedSlot(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goTo, pageIndex]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen();
  }

  const details = selected?.card ? (
    <BinderCardDetails
      card={selected.card}
      availability={selected.availability}
      ownerName={ownerName}
      onClose={() => setSelectedSlot(null)}
    />
  ) : null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 gap-4">
          {isOwner ? (
            <Button
              variant="outline"
              size="icon"
              className="mt-1 shrink-0 rounded-full"
              nativeButton={false}
              render={
                <Link href="/binders" aria-label="Back to binders">
                  <ArrowLeft className="size-4" />
                </Link>
              }
            />
          ) : null}
          <BinderCover
            src={binder.cover_image_url}
            name={binder.name}
            className="hidden h-20 w-16 shrink-0 sm:block"
            sizes="64px"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{binder.name}</h1>
              <VisibilityBadge visibility={binder.visibility} />
            </div>
            {binder.description ? (
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{binder.description}</p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <User className="size-3" />
                </span>
                {ownerName}
              </span>
              <span className="inline-flex items-center gap-1">
                <Layers className="size-3.5" />
                {cardCount} {cardCount === 1 ? "card" : "cards"}
              </span>
              <span className="inline-flex items-center gap-1">
                <BookOpen className="size-3.5" />
                {pageCount} {pageCount === 1 ? "page" : "pages"}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3.5" />
                Updated {formatDate(binder.updated_at)}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => shareBinder(binder)}>
            <Share2 />
            Share
          </Button>
          <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={toggleFullscreen}>
            <Maximize2 />
            Full Screen
          </Button>
          {isOwner ? (
            <Button size="sm" nativeButton={false} render={<Link href={`/binders/${binder.id}/edit`} />}>
              <Pencil />
              Edit
            </Button>
          ) : null}
        </div>
      </div>

      <div className={cn("grid gap-5", details && isDesktop && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
        {/* Binder stage */}
        <div
          ref={stageRef}
          className={cn(
            "relative flex flex-col items-center",
            fullscreen && "justify-center overflow-auto bg-background p-6",
          )}
        >
          {fullscreen ? (
            <Button
              variant="outline"
              size="sm"
              className="absolute top-4 right-4 z-10"
              onClick={toggleFullscreen}
            >
              <Minimize2 />
              Exit
            </Button>
          ) : null}

          <div className="relative w-full max-w-[1000px]">
            <PageArrow side="left" disabled={pageIndex === 0} onClick={() => goTo(pageIndex - 1)} />
            <PageArrow
              side="right"
              disabled={pageIndex >= pages.length - 1}
              onClick={() => goTo(pageIndex + 1)}
            />

            {/* Open binder: cover panel | rings | page */}
            <div className="flex rounded-[22px] bg-[linear-gradient(145deg,oklch(0.3_0.02_225),oklch(0.2_0.015_230))] p-2.5 shadow-[0_24px_50px_-20px_rgba(10,30,45,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-3.5">
              <div className="relative hidden w-[36%] shrink-0 flex-col overflow-hidden rounded-l-[16px] rounded-r-md border border-white/5 bg-[radial-gradient(circle_at_30%_15%,oklch(0.32_0.02_225),oklch(0.22_0.015_230))] p-6 text-white md:flex">
                <div className="pointer-events-none absolute -bottom-10 -left-16 h-48 w-56 rotate-[35deg] bg-primary/70" />
                <div className="pointer-events-none absolute -bottom-2 -left-20 h-40 w-56 rotate-[35deg] bg-[oklch(0.55_0.09_200)]/40" />

                <div className="relative mx-auto mb-6 flex size-16 items-center justify-center rounded-full border-[3px] border-white/25">
                  <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-white/25" />
                  <div className="relative size-5 rounded-full border-[3px] border-white/25 bg-[oklch(0.24_0.015_230)]" />
                </div>

                <h2 className="relative text-xl leading-tight font-semibold italic">{binder.name}</h2>
                <div className="relative mt-2 flex gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="h-1.5 w-4 -skew-x-[30deg] bg-primary" />
                  ))}
                </div>
                {binder.description ? (
                  <p className="relative mt-4 line-clamp-4 text-sm text-white/75">{binder.description}</p>
                ) : null}

                <dl className="relative mt-6 divide-y divide-white/10 rounded-lg border border-white/15 bg-white/5 text-sm backdrop-blur-sm">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <VisibilityIcon visibility={binder.visibility} className="size-4 text-white/60" />
                    <span className="capitalize">{binder.visibility}</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <Layers className="size-4 text-white/60" />
                    {cardCount} {cardCount === 1 ? "card" : "cards"}
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <BookOpen className="size-4 text-white/60" />
                    {pageCount} {pageCount === 1 ? "page" : "pages"}
                  </div>
                </dl>
              </div>

              {/* Spine with rings */}
              <div className="relative hidden w-7 shrink-0 md:block">
                <div className="absolute inset-y-3 left-1/2 w-2 -translate-x-1/2 rounded-full bg-black/30" />
                <div className="absolute inset-y-0 flex w-full flex-col justify-around py-16">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="block h-3 w-full rounded-full bg-[linear-gradient(180deg,#f4f6f8,#9aa4ad_55%,#d7dde2)] shadow-[0_2px_3px_rgba(0,0,0,0.45)]"
                    />
                  ))}
                </div>
              </div>

              {/* Card page */}
              <div className="min-w-0 flex-1">
                <div
                  key={page.id}
                  className={cn(
                    "animate-in fade-in-0 duration-200",
                    direction === 1 ? "slide-in-from-right-3" : "slide-in-from-left-3",
                  )}
                >
                  <BinderPageFrame layout={page.layout} rings={false} className="rounded-[14px] md:rounded-l-md">
                    {page.slots.map((slot, index) =>
                      slot?.card ? (
                        <button
                          key={index}
                          type="button"
                          onClick={() => setSelectedSlot(selectedSlot === index ? null : index)}
                          className="group relative block rounded-[7px] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`${slot.card.name}, view details`}
                        >
                          <SleevePocket card={slot.card} selected={selectedSlot === index} />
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
                        </button>
                      ) : (
                        <SleevePocket key={index} card={null} showEmptyAction={false} />
                      ),
                    )}
                  </BinderPageFrame>
                </div>
              </div>
            </div>
          </div>

          {/* Page pill */}
          <div className="mt-4 inline-flex items-center gap-3 rounded-full border bg-card px-2 py-1.5 text-sm shadow-sm">
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full"
              disabled={pageIndex === 0}
              onClick={() => goTo(pageIndex - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft />
            </Button>
            <span className="tabular-nums">
              <span className="font-medium">
                {page.name ? `${page.name} · ` : ""}Page {pageIndex + 1} of {pages.length}
              </span>
              <span className="text-muted-foreground"> · {cardCount} cards</span>
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {pages.slice(0, 12).map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Go to page ${i + 1}`}
                  className={cn(
                    "size-2 rounded-full transition-colors",
                    i === pageIndex ? "bg-primary" : "bg-border hover:bg-muted-foreground/40",
                  )}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full"
              disabled={pageIndex >= pages.length - 1}
              onClick={() => goTo(pageIndex + 1)}
              aria-label="Next page"
            >
              <ChevronRight />
            </Button>
          </div>

          {cardCount === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">This binder doesn&apos;t have any cards yet.</p>
          ) : null}
        </div>

        {details && isDesktop ? (
          <aside className="self-start overflow-hidden rounded-xl border bg-card shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100svh-7rem)]">
            {details}
          </aside>
        ) : null}
      </div>

      <Sheet
        open={Boolean(details) && !isDesktop}
        onOpenChange={(open) => {
          if (!open) setSelectedSlot(null);
        }}
      >
        <SheetContent side="bottom" className="max-h-[85svh] gap-0 rounded-t-2xl p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Card details</SheetTitle>
          <div className="max-h-[85svh] overflow-y-auto">{details}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PageArrow({
  side,
  disabled,
  onClick,
}: {
  side: "left" | "right";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Previous page" : "Next page"}
      className={cn(
        "absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border bg-card text-foreground shadow-md transition hover:scale-105 disabled:pointer-events-none disabled:opacity-0 sm:flex",
        side === "left" ? "-left-3 xl:-left-5" : "-right-3 xl:-right-5",
      )}
    >
      {side === "left" ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
    </button>
  );
}
