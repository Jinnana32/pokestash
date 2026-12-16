"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Home, Loader2, MoreHorizontal, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { CardDetailsDialog } from "@/components/deck-builder/card-details-dialog";
import { CoinFlipDialog } from "@/components/playtest/coin-flip-dialog";
import { PlayGuideDialog } from "@/components/playtest/play-guide-dialog";
import { PlayDeckSwitcher } from "@/components/playtest/play-deck-switcher";
import {
  CardFace,
  EmptySlotMark,
  HOLD_TO_DRAG_MS,
  PlayCardView,
  ZoneSlot,
} from "@/components/playtest/playmat-ui-mobile";
import { AttachmentViewer, PokemonCardStack } from "@/components/playtest/pokemon-attachments-mobile";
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useDeck, useDeckCards } from "@/hooks/use-decks";
import {
  addDamage,
  discardAll,
  discardAllEnergy,
  draw,
  benchCardAt,
  evolveOnto,
  isEnergy,
  isPokemon,
  isTool,
  tableMoveError,
  flipCard,
  flipCoin,
  getCard,
  locateCard,
  moveToTopOrBottom,
  moveTop,
  keepOpening,
  mulligan,
  peekDeck,
  resetGame,
  returnPokemonDiscardRest,
  setDamage,
  shuffleDeck,
  shuffleHandIntoDeckAndDraw,
  putHandOnBottomAndDraw,
  shuffleIntoDeck,
  sortCards,
  startGame,
  switchWithTopOfDeck,
  toggleMarker,
  tryAttachCard,
  tryMoveCard,
} from "@/lib/playtest/engine";
import { splitPlayAttachments } from "@/lib/playtest/attachments";
import type { PlayCard, PlayState, ZoneId } from "@/lib/playtest/types";
import type { CardWithSet, DeckCardWithCard } from "@/lib/types/database";
import { cn } from "@/lib/utils";

function enrichTrainerSubtypes(
  rows: DeckCardWithCard[],
  trainerTypes: Record<string, string>,
): DeckCardWithCard[] {
  return rows.map((row) => {
    const trainerType = trainerTypes[row.cards.id];
    if (!trainerType) return row;
    return {
      ...row,
      cards: {
        ...row.cards,
        subtypes: [...new Set([...(row.cards.subtypes ?? []), trainerType])],
      },
    };
  });
}

function canDropOntoPokemon(card: PlayCard) {
  return isPokemon(card.card) || isEnergy(card.card) || isTool(card.card);
}

function fieldOccupant(state: PlayState, overId: string) {
  if (overId === "active") return state.zones.active[0] ?? null;
  if (!overId.startsWith("bench-slot:")) return null;
  const index = Number(overId.slice("bench-slot:".length));
  return Number.isInteger(index) ? benchCardAt(state, index) : null;
}

type MenuItem = { label: string; shortcut?: string; onSelect: () => void };

type MenuState = {
  x: number;
  y: number;
  title: string;
  items: MenuItem[];
};

type ViewerState =
  | { title: string; kind: "deck" }
  | { title: string; kind: "top"; count: number }
  | { title: string; kind: "bottom"; count: number }
  | { title: string; kind: "zone"; zone: ZoneId }
  | { title: string; kind: "stack"; instanceId: string }
  | { title: string; kind: "evolution"; instanceId: string }
  | { title: string; kind: "energy"; instanceId: string }
  | { title: string; kind: "tools"; instanceId: string };

function cardsForViewer(state: PlayState, viewer: ViewerState): PlayCard[] {
  if (viewer.kind === "deck") return state.zones.deck;
  if (viewer.kind === "top") return peekDeck(state, viewer.count, "top");
  if (viewer.kind === "bottom") return peekDeck(state, viewer.count, "bottom");
  if (viewer.kind === "zone") return state.zones[viewer.zone];
  const card = getCard(state, viewer.instanceId);
  if (!card) return [];
  if (viewer.kind === "evolution") return [...card.evolution, card];
  if (viewer.kind === "energy") return splitPlayAttachments(card).energy;
  if (viewer.kind === "tools") {
    return splitPlayAttachments(card).tools;
  }
  return [card, ...card.evolution, ...card.attached];
}

type PromptState = {
  title: string;
  label: string;
  onSubmit: (value: number) => void;
};

export function PlaytestBoardMobile({ deckId }: { deckId: string }) {
  const { data: deck, isLoading: deckLoading } = useDeck(deckId);
  const { data: deckCards, isLoading: cardsLoading } = useDeckCards(deckId);
  const [state, setState] = useState<PlayState | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [sortedViewer, setSortedViewer] = useState(false);
  const [sortedHand, setSortedHand] = useState(false);
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [promptValue, setPromptValue] = useState("1");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<"attach" | "evolve" | null>(null);
  const [handDiscardRemaining, setHandDiscardRemaining] = useState<number | null>(null);
  const [detailsCard, setDetailsCard] = useState<CardWithSet | null>(null);
  const [bootId, setBootId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [showPrizes, setShowPrizes] = useState(false);
  const [prizeModalOpen, setPrizeModalOpen] = useState(false);
  const [coinFlipOpen, setCoinFlipOpen] = useState(false);
  const [coinFlipKey, setCoinFlipKey] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [trainerTypes, setTrainerTypes] = useState<Record<string, string> | null>(null);
  const [loadedDeckId, setLoadedDeckId] = useState(deckId);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { delay: HOLD_TO_DRAG_MS, tolerance: 8 } }));
  const handScrollRef = useRef<HTMLDivElement>(null);
  const handPanRef = useRef<{ x: number; y: number; left: number; axis: "x" | "y" | null } | null>(null);
  const handDidPanRef = useRef(false);
  const dragIdRef = useRef<string | null>(null);
  dragIdRef.current = dragId;
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  const playRows = useMemo(() => {
    if (!deckCards || !trainerTypes) return null;
    return enrichTrainerSubtypes(deckCards, trainerTypes);
  }, [deckCards, trainerTypes]);

  useEffect(() => {
    if (!deckCards) return;
    const trainerIds = [
      ...new Set(
        deckCards
          .filter((row) => /trainer/i.test(row.cards.supertype))
          .map((row) => row.cards.id),
      ),
    ];
    let cancelled = false;
    Promise.all(
      trainerIds.map(async (id) => {
        const res = await fetch(`/api/cards/${encodeURIComponent(id)}/details`);
        const body = await res.json().catch(() => null);
        return [id, typeof body?.data?.trainerType === "string" ? body.data.trainerType : ""] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) setTrainerTypes(Object.fromEntries(entries));
      })
      .catch(() => {
        if (!cancelled) setTrainerTypes({});
      });
    return () => {
      cancelled = true;
    };
  }, [deckCards]);

  if (loadedDeckId !== deckId) {
    setLoadedDeckId(deckId);
    setTrainerTypes(null);
    setState(null);
    setBootId(null);
    setSelectedId(null);
    setPending(null);
    setViewer(null);
    setMenu(null);
    setShowPrizes(false);
    setPrizeModalOpen(false);
    setHandDiscardRemaining(null);
    setCoinFlipOpen(false);
    setGuideOpen(false);
    setDetailsCard(null);
    setDragId(null);
  } else if (isClient && playRows && bootId !== deckId) {
    setBootId(deckId);
    setState(startGame(playRows));
  }

  function apply(next: PlayState) {
    setState(next);
    setMenu(null);
  }

  const applyMove = useCallback((instanceId: string, to: ZoneId, benchSlot?: number) => {
    if (!state) return;
    const result = tryMoveCard(state, instanceId, to, benchSlot);
    if (result.error) {
      toast.error(result.error);
      setMenu(null);
      return;
    }
    setState(result.state);
    setMenu(null);
  }, [state]);

  function startFresh() {
    if (!playRows) return;
    apply(startGame(playRows));
    setSelectedId(null);
    setPending(null);
    setViewer(null);
    setShowPrizes(false);
    setPrizeModalOpen(false);
    setHandDiscardRemaining(null);
    setCoinFlipOpen(false);
    setGuideOpen(false);
  }

  function resetPlay() {
    if (!state) return;
    apply(resetGame(state));
    setSelectedId(null);
    setPending(null);
    setShowPrizes(false);
    setPrizeModalOpen(false);
    setHandDiscardRemaining(null);
    setCoinFlipOpen(false);
    setGuideOpen(false);
  }

  function runCoinFlip() {
    if (!state) return;
    apply(flipCoin(state));
    setCoinFlipKey((current) => current + 1);
    setCoinFlipOpen(true);
  }

  function runMulligan() {
    if (!state) return;
    apply(mulligan(state));
    setSelectedId(null);
    setPending(null);
    setHandDiscardRemaining(null);
  }

  function openMenu(event: MouseEvent, next: MenuState) {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ ...next, x: event.clientX, y: event.clientY });
  }

  function zoneOf(instanceId: string): ZoneId {
    return (state && locateCard(state, instanceId)?.zone) || "table";
  }

  function applyAttach(instanceId: string, targetId: string) {
    if (!state) return;
    const result = tryAttachCard(state, instanceId, targetId);
    if (result.error) {
      toast.error(result.error);
      setMenu(null);
      setPending(null);
      return;
    }
    apply(result.state);
    setPending(null);
  }

  function resolveTarget(instanceId: string) {
    if (!state || !selectedId || !pending) return false;
    if (pending === "attach") applyAttach(selectedId, instanceId);
    else {
      apply(evolveOnto(state, selectedId, instanceId));
      setPending(null);
    }
    return true;
  }

  function cardMenu(event: MouseEvent, card: PlayCard, zone = zoneOf(card.instanceId)) {
    setSelectedId(card.instanceId);
    const location = state ? locateCard(state, card.instanceId) : null;
    const attachedTo = location?.parentId;
    const inPlay = zone === "active" || zone === "bench";
    const onField = inPlay || zone === "stadium" || zone === "table";
    const hidden = card.faceDown;
    const items: MenuItem[] = [];
    if (attachedTo) {
      if (!hidden) {
        items.push({
          label: "Show Details",
          onSelect: () => {
            setDetailsCard(card.card);
            setMenu(null);
          },
        });
      }
      items.push(
        { label: "Detach to Hand", shortcut: "h", onSelect: () => applyMove(card.instanceId, "hand") },
        { label: "Detach to Discard", shortcut: "d", onSelect: () => applyMove(card.instanceId, "discard") },
        { label: "To Lost Zone", shortcut: "l", onSelect: () => applyMove(card.instanceId, "lostZone") },
        { label: "Shuffle Into Deck", shortcut: "s", onSelect: () => apply(shuffleIntoDeck(state!, card.instanceId)) },
      );
      openMenu(event, { x: 0, y: 0, title: hidden ? "Attachment" : card.card.name, items });
      return;
    }
    if (onField) {
      items.push({
        label: "Show All",
        onSelect: () => {
          setViewer({ title: card.card.name, kind: "stack", instanceId: card.instanceId });
          setMenu(null);
        },
      });
      if (!hidden) {
        items.push({
          label: "Show Details",
          onSelect: () => {
            setDetailsCard(card.card);
            setMenu(null);
          },
        });
      }
    }
    if (inPlay) {
      items.push(
        { label: "Damage", onSelect: () => askNumber("Damage", "Amount", (value) => apply(addDamage(state!, card.instanceId, value))) },
        { label: "Heal", onSelect: () => askNumber("Heal", "Amount", (value) => apply(addDamage(state!, card.instanceId, -value))) },
        { label: "Set Damage", onSelect: () => askNumber("Set Damage", "Damage", (value) => apply(setDamage(state!, card.instanceId, value))) },
      );
    }
    if (zone !== "hand") {
      items.push({
        label: "To Hand",
        shortcut: "h",
        onSelect: () => applyMove(card.instanceId, "hand"),
      });
    }
    if (zone !== "discard") {
      items.push({
        label: "To Discard",
        shortcut: "d",
        onSelect: () => applyMove(card.instanceId, "discard"),
      });
    }
    items.push(
      { label: "To Bench", shortcut: "b", onSelect: () => applyMove(card.instanceId, "bench") },
      { label: "To Active", shortcut: "a", onSelect: () => applyMove(card.instanceId, "active") },
      { label: "To Stadium", shortcut: "g", onSelect: () => applyMove(card.instanceId, "stadium") },
      { label: "Shuffle Into Deck", shortcut: "s", onSelect: () => apply(shuffleIntoDeck(state!, card.instanceId)) },
      { label: "To Top of Deck", shortcut: "t", onSelect: () => apply(moveToTopOrBottom(state!, card.instanceId, "top")) },
      { label: "To Bottom of Deck", shortcut: "m", onSelect: () => apply(moveToTopOrBottom(state!, card.instanceId, "bottom")) },
      { label: "To Lost Zone", shortcut: "l", onSelect: () => applyMove(card.instanceId, "lostZone") },
      { label: "To Prizes", shortcut: "p", onSelect: () => applyMove(card.instanceId, "prizes") },
    );
    if (!tableMoveError(card.card)) {
      items.push({ label: "To Table", shortcut: "x", onSelect: () => applyMove(card.instanceId, "table") });
    }
    items.push(
      {
        label: "Attach",
        shortcut: "q",
        onSelect: () => {
          setPending("attach");
          setMenu(null);
        },
      },
      {
        label: "Evolve",
        shortcut: "e",
        onSelect: () => {
          setPending("evolve");
          setMenu(null);
        },
      },
      { label: "Switch With Top of Deck", onSelect: () => apply(switchWithTopOfDeck(state!, card.instanceId)) },
    );
    if (inPlay) {
      items.push(
        { label: "Toggle Marker", shortcut: "u", onSelect: () => apply(toggleMarker(state!, card.instanceId)) },
        { label: "Move to Bench", shortcut: "b", onSelect: () => applyMove(card.instanceId, "bench") },
        { label: "Discard All", shortcut: "d", onSelect: () => apply(discardAll(state!, card.instanceId)) },
        { label: "Return to Hand", shortcut: "h", onSelect: () => applyMove(card.instanceId, "hand") },
        { label: "Return Pokémon, Discard Rest", onSelect: () => apply(returnPokemonDiscardRest(state!, card.instanceId)) },
        { label: "Discard All Energy", onSelect: () => apply(discardAllEnergy(state!, card.instanceId)) },
      );
    }
    if (!onField && !hidden) {
      items.push({
        label: "Show Details",
        onSelect: () => {
          setDetailsCard(card.card);
          setMenu(null);
        },
      });
    }
    openMenu(event, {
      x: 0,
      y: 0,
      title: hidden ? "Prize" : card.card.name,
      items,
    });
  }

  function tapCard(card: PlayCard, zone = zoneOf(card.instanceId)) {
    if (handDiscardRemaining && zone === "hand") {
      discardFromHand(card.instanceId);
      return;
    }
    cardMenu(
      { preventDefault() {}, stopPropagation() {}, clientX: 0, clientY: 0 } as MouseEvent,
      card,
      zone,
    );
  }

  function discardFromHand(instanceId: string) {
    if (!state || handDiscardRemaining == null || handDiscardRemaining <= 0) return;
    if (!state.zones.hand.some((card) => card.instanceId === instanceId)) return;
    const result = tryMoveCard(state, instanceId, "discard");
    if (result.error) {
      toast.error(result.error);
      return;
    }
    setState(result.state);
    setMenu(null);
    const leftToDiscard = handDiscardRemaining - 1;
    if (leftToDiscard <= 0 || result.state.zones.hand.length <= 0) setHandDiscardRemaining(null);
    else setHandDiscardRemaining(leftToDiscard);
  }

  function handMenu(event: MouseEvent) {
    if (!state) return;
    openMenu(event, {
      x: 0,
      y: 0,
      title: "Hand",
      items: [
        {
          label: "Shuffle Hand Into Deck, Draw X",
          onSelect: () =>
            askNumber("Shuffle Hand Into Deck, Draw X", "Cards", (value) => {
              setHandDiscardRemaining(null);
              apply(shuffleHandIntoDeckAndDraw(state, value));
            }),
        },
        {
          label: "Put Hand on Bottom, Draw X",
          onSelect: () =>
            askNumber("Put Hand on Bottom, Draw X", "Cards", (value) => {
              setHandDiscardRemaining(null);
              apply(putHandOnBottomAndDraw(state, value));
            }),
        },
        {
          label: "Discard N from Hand",
          onSelect: () =>
            askNumber("Discard N from Hand", "Cards", (value) => {
              const count = Math.max(0, Math.floor(value));
              if (!count || !state.zones.hand.length) return;
              setHandDiscardRemaining(count);
            }),
        },
      ],
    });
  }

  function deckMenu(event: MouseEvent) {
    if (!state) return;
    openMenu(event, {
      x: 0,
      y: 0,
      title: "Deck",
      items: [
        { label: "Shuffle", shortcut: "s", onSelect: () => apply(shuffleDeck(state)) },
        { label: "Draw", shortcut: "1", onSelect: () => apply(draw(state, 1)) },
        { label: "Draw X", shortcut: "1...9", onSelect: () => askNumber("Draw X", "Cards", (value) => apply(draw(state, value))) },
        {
          label: "View All",
          shortcut: "v",
          onSelect: () => {
            setViewer({ title: "Deck", kind: "deck" });
            setMenu(null);
          },
        },
        {
          label: "View Top X",
          shortcut: "Alt+1...9",
          onSelect: () =>
            askNumber("View Top X", "Cards", (value) =>
              setViewer({ title: "Top of Deck", kind: "top", count: value }),
            ),
        },
        {
          label: "View Bottom X",
          onSelect: () =>
            askNumber("View Bottom X", "Cards", (value) =>
              setViewer({ title: "Bottom of Deck", kind: "bottom", count: value }),
            ),
        },
        { label: "Discard Top Card", onSelect: () => apply(moveTop(state, "deck", "discard")) },
        { label: "Lost Zone Top Card", onSelect: () => apply(moveTop(state, "deck", "lostZone")) },
        { label: "Prize Top Card", onSelect: () => apply(moveTop(state, "deck", "prizes")) },
      ],
    });
  }

  function zoneMenu(event: MouseEvent, title: string, zone: ZoneId) {
    if (zone === "prizes") {
      event.preventDefault();
      event.stopPropagation();
      setPrizeModalOpen(true);
      return;
    }
    openMenu(event, {
      x: 0,
      y: 0,
      title,
      items: [
        {
          label: "View All",
          onSelect: () => {
            setViewer({ title, kind: "zone", zone });
            setMenu(null);
          },
        },
      ],
    });
  }

  function askNumber(title: string, label: string, onSubmit: (value: number) => void) {
    setPrompt({ title, label, onSubmit });
    setPromptValue("1");
    setMenu(null);
  }

  function onDragStart(event: DragStartEvent) {
    setDragId(String(event.active.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setDragId(null);
    if (!state || !event.over) return;
    const activeId = String(event.active.id);
    const overId = String(event.over.id);
    if (overId.startsWith("card:")) {
      const targetId = overId.slice(5);
      if (targetId === activeId) return;
      const targetZone = zoneOf(targetId);
      if (targetZone === "active" || targetZone === "bench") {
        if (pending === "evolve") {
          apply(evolveOnto(state, activeId, targetId));
          setPending(null);
        } else {
          applyAttach(activeId, targetId);
        }
      }
      return;
    }
    const occupant = fieldOccupant(state, overId);
    const source = getCard(state, activeId);
    if (occupant && source && occupant.instanceId !== activeId && canDropOntoPokemon(source)) {
      applyAttach(activeId, occupant.instanceId);
      return;
    }
    if (overId.startsWith("bench-slot:")) {
      const slot = Number(overId.slice("bench-slot:".length));
      applyMove(activeId, "bench", Number.isInteger(slot) ? slot : undefined);
      return;
    }
    applyMove(activeId, overId as ZoneId);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!state) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      if (event.key === "Escape") {
        setMenu(null);
        setViewer(null);
        setPending(null);
        setPrizeModalOpen(false);
        setHandDiscardRemaining(null);
        setCoinFlipOpen(false);
        setGuideOpen(false);
        return;
      }
      if (viewer || prompt || detailsCard || prizeModalOpen || handDiscardRemaining || coinFlipOpen || guideOpen) return;
      if (event.key === "s" && !selectedId) {
        event.preventDefault();
        apply(shuffleDeck(state));
      }
      if (event.key.toLowerCase() === "v") {
        event.preventDefault();
        setViewer({ title: "Deck", kind: "deck" });
      }
      if (/^[1-9]$/.test(event.key) && event.altKey) {
        event.preventDefault();
        setViewer({
          title: "Top of Deck",
          kind: "top",
          count: Number(event.key),
        });
        return;
      }
      if (/^[1-9]$/.test(event.key) && !event.altKey && !selectedId) {
        event.preventDefault();
        apply(draw(state, Number(event.key)));
        return;
      }
      if (!selectedId) return;
      const locationCard = getCard(state, selectedId);
      if (!locationCard) return;
      const key = event.key.toLowerCase();
      const handled = ["h", "d", "b", "a", "g", "s", "t", "m", "l", "p", "x", "q", "e", "u"];
      if (!handled.includes(key)) return;
      event.preventDefault();
      if (key === "h") applyMove(selectedId, "hand");
      if (key === "d") applyMove(selectedId, "discard");
      if (key === "b") applyMove(selectedId, "bench");
      if (key === "a") applyMove(selectedId, "active");
      if (key === "g") applyMove(selectedId, "stadium");
      if (key === "s") apply(shuffleIntoDeck(state, selectedId));
      if (key === "t") apply(moveToTopOrBottom(state, selectedId, "top"));
      if (key === "m") apply(moveToTopOrBottom(state, selectedId, "bottom"));
      if (key === "l") applyMove(selectedId, "lostZone");
      if (key === "p") applyMove(selectedId, "prizes");
      if (key === "x") applyMove(selectedId, "table");
      if (key === "q") setPending("attach");
      if (key === "e") setPending("evolve");
      if (key === "u") apply(toggleMarker(state, selectedId));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, selectedId, viewer, prompt, detailsCard, prizeModalOpen, handDiscardRemaining, coinFlipOpen, guideOpen, applyMove]);

  const viewerCards = useMemo(() => {
    if (!viewer || !state) return [];
    const cards = cardsForViewer(state, viewer);
    return sortedViewer ? sortCards(cards) : cards;
  }, [viewer, sortedViewer, state]);

  const handCards = useMemo(() => {
    if (!state) return [];
    return sortedHand ? sortCards(state.zones.hand) : state.zones.hand;
  }, [sortedHand, state]);

  const dragged = state && dragId ? getCard(state, dragId) : null;

  if (deckLoading || cardsLoading || !state) {
    return (
      <div className="flex h-full items-center justify-center gap-2 bg-[#080D18] text-[#A6B0C2]">
        <Loader2 className="size-4 animate-spin" />
        Opening NightJoker…
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#080D18]">
        <p className="text-[#A6B0C2]">Deck not found.</p>
        <Button variant="outline" render={<Link href="/decks">Back to decks</Link>} />
      </div>
    );
  }

  if (!deckCards?.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#080D18]">
        <p className="text-[#A6B0C2]">Add cards to this deck before playing.</p>
        <Button variant="outline" nativeButton={false} render={<Link href={`/decks/${deck.id}`} />}>
          Back to Deck
        </Button>
      </div>
    );
  }

  const prizeCount = state.zones.prizes.length;
  const active = state.zones.active[0];
  const stadium = state.zones.stadium[0];
  const discardTop = state.zones.discard.at(-1);
  const tableCards = state.zones.table;

  function onHandPointerDown(event: PointerEvent<HTMLDivElement>) {
    const scroller = handScrollRef.current;
    if (!scroller) return;
    handDidPanRef.current = false;
    handPanRef.current = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, axis: null };

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const pan = handPanRef.current;
      const scrollerEl = handScrollRef.current;
      if (!pan || !scrollerEl || dragIdRef.current) return;
      const dx = moveEvent.clientX - pan.x;
      const dy = moveEvent.clientY - pan.y;
      if (!pan.axis) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        pan.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      }
      if (pan.axis === "x") {
        handDidPanRef.current = true;
        scrollerEl.scrollLeft = pan.left - dx;
      }
    };
    const onUp = () => {
      handPanRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function onHandClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!handDidPanRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    handDidPanRef.current = false;
  }

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#080D18] text-white">
        <div className="flex shrink-0 items-center gap-3 bg-[#080D18] px-2.5 pt-[max(0.45rem,env(safe-area-inset-top))] pb-1.5">
          <PlayDeckSwitcher
            currentDeckId={deck.id}
            currentDeckName={deck.name}
            align="start"
            className="ml-0 min-w-0"
          />
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Link
            href={`/decks/${deck.id}`}
            aria-label="Back to deck"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
          >
            <Home className="size-3.5" />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="More actions"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="z-[80] min-w-44 border-0 bg-[#0B1220] text-white ring-1 ring-[#FF275E]/30"
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={startFresh}
                >
                  New Hand
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={runMulligan}
                >
                  Mulligan
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={() => apply(draw(state, 1))}
                >
                  Draw
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={() => apply(shuffleDeck(state))}
                >
                  Shuffle
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={resetPlay}
                >
                  Reset
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={() => setGuideOpen(true)}
                >
                  Guide
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-white focus:bg-white/10 focus:text-white"
                  onClick={runCoinFlip}
                >
                  Flip Coin
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {state.coin || state.mulligans > 0 ? (
                <>
                  <DropdownMenuSeparator className="bg-white/10" />
                  <DropdownMenuGroup>
                    {state.coin ? (
                      <DropdownMenuLabel className="capitalize text-[#A6B0C2]">
                        Last coin: {state.coin}
                      </DropdownMenuLabel>
                    ) : null}
                    {state.mulligans > 0 ? (
                      <DropdownMenuLabel className="text-[#A6B0C2]">
                        {state.mulligans} mulligan{state.mulligans === 1 ? "" : "s"}
                      </DropdownMenuLabel>
                    ) : null}
                  </DropdownMenuGroup>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
          </div>
        </div>

        {pending ? (
          <div className="border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
            Tap a Pokémon in Active or Bench to {pending}.
          </div>
        ) : handDiscardRemaining ? (
          <div className="border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
            Tap {handDiscardRemaining} card{handDiscardRemaining === 1 ? "" : "s"} in your hand to discard.
          </div>
        ) : state.awaitingMulligan ? (
          <div className="flex items-center gap-2 border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
            <span className="min-w-0 flex-1">No Basic Pokémon in this hand.</span>
            <button
              type="button"
              className="shrink-0 font-semibold text-white underline-offset-2 hover:underline"
              onClick={runMulligan}
            >
              Mulligan
            </button>
            <button
              type="button"
              className="shrink-0 font-semibold text-white underline-offset-2 hover:underline"
              onClick={() => apply(keepOpening(state))}
            >
              Keep
            </button>
          </div>
        ) : null}

        <div className="relative min-h-0 flex-1 overflow-hidden">
          <Image
            src="/nightjoker/playmat-bg.jpg"
            alt=""
            fill
            sizes="430px"
            className="pointer-events-none object-cover object-[68%_58%]"
            priority
          />
          <div className="pointer-events-none absolute inset-0 bg-[#080D18]/18" />

          <div className="relative z-10 flex h-full min-h-0 flex-col px-1.5 pt-1 pb-0.5">
            <div className="mt-1 grid min-h-0 w-full flex-1 grid-cols-[minmax(68px,20%)_minmax(0,1fr)_minmax(68px,20%)] grid-rows-[auto_minmax(0,1fr)] items-start gap-x-1.5 gap-y-3 px-0.5">
              <div className="flex justify-center pt-1">
                <ZoneSlot
                  id="stadium"
                  bare
                  brackets={!stadium}
                  className="aspect-[5/7] w-[72%] max-w-[64px] overflow-visible"
                  onMenu={(event) => zoneMenu(event, "Stadium", "stadium")}
                >
                  {stadium ? (
                    <PlayCardView
                      card={stadium}
                      className="h-full w-full"
                      selected={selectedId === stadium.instanceId}
                      onSelect={() => tapCard(stadium, "stadium")}
                      onMenu={(event) => cardMenu(event, stadium, "stadium")}
                      onDoubleClick={(event) => cardMenu(event, stadium, "stadium")}
                    />
                  ) : (
                    <EmptySlotMark icon="stadium" label="Stadium" />
                  )}
                </ZoneSlot>
              </div>

              <div className="flex justify-center pb-5 pt-1">
                <ZoneSlot
                  id="active"
                  accent="magenta"
                  className="aspect-[5/7] w-full max-w-[100px] overflow-visible rounded-[14px] bg-[#080D18]/16 p-0"
                  onMenu={(event) => zoneMenu(event, "Active", "active")}
                >
                  {active ? (
                    <PokemonCardStack
                      card={active}
                      density="active"
                      droppable
                      cardClassName="h-full w-full"
                      selected={selectedId === active.instanceId}
                      selectedId={selectedId}
                      onSelect={() => {
                        if (resolveTarget(active.instanceId)) return;
                        tapCard(active, "active");
                      }}
                      onMenu={(event, card) => cardMenu(event, card, "active")}
                      onDoubleClick={(event, card) => cardMenu(event, card, "active")}
                      onInspect={(card) => setDetailsCard(card.card)}
                      onOpenEvolution={() =>
                        setViewer({ title: `${active.card.name} evolution`, kind: "evolution", instanceId: active.instanceId })
                      }
                      onOpenEnergy={() =>
                        setViewer({ title: `${active.card.name} Energy`, kind: "energy", instanceId: active.instanceId })
                      }
                    />
                  ) : (
                    <EmptySlotMark label="Active" />
                  )}
                </ZoneSlot>
              </div>

              <div aria-hidden className="min-h-0" />

              <ZoneSlot
                id="prizes"
                bare
                className="w-full max-w-[78px] justify-start justify-self-center"
                onMenu={(event) => zoneMenu(event, "Prizes", "prizes")}
                onClick={() => setPrizeModalOpen(true)}
              >
                <div className="relative w-full shrink-0">
                  {state.zones.prizes.length ? (
                    <>
                      <div
                        className="invisible aspect-[245/342] w-full"
                        style={{ marginBottom: (state.zones.prizes.length - 1) * 20 }}
                      />
                      {state.zones.prizes.map((card, index) => {
                        const prize = { ...card, faceDown: showPrizes ? false : card.faceDown };
                        return (
                          <div
                            key={card.instanceId}
                            className="absolute left-0 w-full"
                            style={{
                              top: index * 20,
                              zIndex: state.zones.prizes.length - index,
                            }}
                          >
                            <PlayCardView
                              card={prize}
                              className="aspect-[245/342] h-auto w-full"
                              selected={selectedId === card.instanceId}
                              onSelect={() => setPrizeModalOpen(true)}
                              onMenu={() => setPrizeModalOpen(true)}
                            />
                          </div>
                        );
                      })}
                    </>
                  ) : (
                    <EmptySlotMark />
                  )}
                </div>
              </ZoneSlot>

              <ZoneSlot
                id="table"
                bare
                className="min-h-[110px] h-full w-full self-stretch"
                onMenu={(event) => zoneMenu(event, "Play Area", "table")}
              >
                {tableCards.length === 0 ? (
                  <p className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-medium tracking-[0.18em] text-white/45 uppercase">
                    Play Area
                  </p>
                ) : null}
                <div className="flex h-full min-h-[110px] w-full items-center justify-center gap-1.5 overflow-x-auto px-1">
                  {tableCards.map((card) => (
                    <PlayCardView
                      key={card.instanceId}
                      card={card}
                      className="aspect-[245/342] h-[88%] max-h-[132px] w-auto max-w-[94px] shrink-0"
                      selected={selectedId === card.instanceId}
                      onSelect={() => {
                        if (resolveTarget(card.instanceId)) return;
                        tapCard(card, "table");
                      }}
                      onMenu={(event) => cardMenu(event, card, "table")}
                      onDoubleClick={(event) => cardMenu(event, card, "table")}
                    />
                  ))}
                </div>
              </ZoneSlot>

              <div className="flex w-full max-w-[78px] flex-col gap-2 justify-self-center">
                <ZoneSlot
                  id="deck"
                  accent="cyan"
                  className="aspect-[5/7] w-full overflow-hidden rounded-[12px] bg-[#080D18]/28 p-0"
                  onMenu={deckMenu}
                  onClick={deckMenu}
                >
                  {state.zones.deck.length ? (
                    <div className="relative h-full w-full">
                      <span className="absolute inset-[4%] block opacity-50">
                        <CardFace
                          card={{
                            instanceId: "deck-shadow",
                            card: state.zones.deck[0]!.card,
                            faceDown: true,
                            damage: 0,
                            marker: false,
                            attached: [],
                            evolution: [],
                          }}
                          className="h-full w-full"
                        />
                      </span>
                      <span className="absolute inset-0 block">
                        <CardFace
                          card={{
                            instanceId: "deck-top",
                            card: state.zones.deck[0]!.card,
                            faceDown: true,
                            damage: 0,
                            marker: false,
                            attached: [],
                            evolution: [],
                          }}
                          className="h-full w-full"
                        />
                      </span>
                    </div>
                  ) : (
                    <EmptySlotMark icon="deck" />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#080D18]/55 px-0.5 py-0.5 text-center">
                    <p className="text-[8px] font-semibold tracking-[0.12em] text-white">
                      DECK
                    </p>
                    <p className="text-[11px] font-bold leading-none text-white">{state.zones.deck.length}</p>
                  </div>
                </ZoneSlot>

                <ZoneSlot
                  id="discard"
                  accent="cyan"
                  className="aspect-[5/7] w-full overflow-hidden rounded-[12px] bg-[#080D18]/28 p-0"
                  onMenu={(event) => zoneMenu(event, "Discard", "discard")}
                  onClick={() =>
                    state.zones.discard.length && setViewer({ title: "Discard", kind: "zone", zone: "discard" })
                  }
                >
                  {discardTop ? (
                    <PlayCardView
                      card={{ ...discardTop, faceDown: false }}
                      className="h-full w-full"
                      selected={selectedId === discardTop.instanceId}
                      onSelect={() => setViewer({ title: "Discard", kind: "zone", zone: "discard" })}
                      onMenu={(event) => cardMenu(event, discardTop, "discard")}
                    />
                  ) : (
                    <EmptySlotMark icon="discard" />
                  )}
                  <p className="pointer-events-none absolute inset-x-0 top-0 bg-[#080D18]/55 py-0.5 text-center text-[10px] font-bold text-white">
                    {state.zones.discard.length}
                  </p>
                </ZoneSlot>
              </div>
            </div>

            <ZoneSlot id="bench" bare className="mt-2 w-full shrink-0 justify-end">
              <div className="grid w-full grid-cols-5 gap-1">
                {Array.from({ length: 5 }, (_, index) => {
                  const card = benchCardAt(state, index);
                  return (
                    <ZoneSlot
                      key={index}
                      id={`bench-slot:${index}`}
                      accent="plain"
                      className="aspect-[5/7] overflow-visible rounded-[10px] border-white/55 bg-[#080D18]/12 p-0"
                    >
                      {card ? (
                        <PokemonCardStack
                          card={card}
                          density="bench"
                          droppable
                          cardClassName="h-full w-full"
                          selected={selectedId === card.instanceId}
                          selectedId={selectedId}
                          onSelect={() => {
                            if (resolveTarget(card.instanceId)) return;
                            tapCard(card, "bench");
                          }}
                          onMenu={(event, menuCard) => cardMenu(event, menuCard, "bench")}
                          onDoubleClick={(event, menuCard) => cardMenu(event, menuCard, "bench")}
                          onInspect={(inspectCard) => setDetailsCard(inspectCard.card)}
                          onOpenEvolution={() =>
                            setViewer({
                              title: `${card.card.name} evolution`,
                              kind: "evolution",
                              instanceId: card.instanceId,
                            })
                          }
                          onOpenEnergy={() =>
                            setViewer({
                              title: `${card.card.name} Energy`,
                              kind: "energy",
                              instanceId: card.instanceId,
                            })
                          }
                        />
                      ) : (
                        <EmptySlotMark />
                      )}
                    </ZoneSlot>
                  );
                })}
              </div>
            </ZoneSlot>
          </div>
        </div>

        <ZoneSlot
          id="hand"
          bare
          className="relative w-full shrink-0 items-stretch overflow-visible px-2 pt-1.5 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
        >
          <div className="pointer-events-none absolute inset-x-[-12%] top-1 bottom-[-18%] rounded-[50%] border-t-2 border-[#FF275E]/80 bg-[radial-gradient(90%_70%_at_50%_0%,rgba(255,39,94,0.32),rgba(8,13,24,0.97)_62%)] shadow-[0_-12px_30px_rgba(255,39,94,0.32)]" />
          <div
            ref={handScrollRef}
            className="relative z-10 flex h-[136px] w-full items-end overflow-x-auto overflow-y-hidden pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onPointerDownCapture={onHandPointerDown}
            onClickCapture={onHandClickCapture}
          >
            <div className="flex w-max min-w-full shrink-0 items-end justify-center px-8">
              {handCards.map((card, index) => (
                <div
                  key={card.instanceId}
                  className="relative shrink-0"
                  style={{
                    marginLeft: index === 0 ? 0 : -20,
                    zIndex: selectedId === card.instanceId ? 30 : index + 1,
                  }}
                >
                  <PlayCardView
                    card={card}
                    className="w-[78px]"
                    selected={selectedId === card.instanceId}
                    onSelect={() => tapCard(card, "hand")}
                    onMenu={(event) => cardMenu(event, card, "hand")}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="relative z-10 flex w-full items-center gap-2 pt-1">
            <button
              type="button"
              aria-label={sortedHand ? "Show natural hand order" : "Sort hand"}
              className="inline-flex size-8 items-center justify-center rounded-full border border-[#FF275E]/45 bg-[#0B1220]/80 text-white"
              onClick={() => setSortedHand((current) => !current)}
            >
              <SlidersHorizontal className="size-3.5" />
            </button>
            <button
              type="button"
              className="flex-1 text-center text-[11px] font-semibold tracking-[0.16em] text-white"
              onClick={handMenu}
            >
              HAND ({state.zones.hand.length})
            </button>
            <button
              type="button"
              className="text-[10px] font-semibold tracking-[0.12em] text-[#A6B0C2] uppercase"
              onClick={() => setSortedHand((current) => !current)}
            >
              {sortedHand ? "Sorted" : "Natural"}
            </button>
          </div>
        </ZoneSlot>
      </div>

      <Sheet
        open={!!menu}
        onOpenChange={(open) => {
          if (!open) setMenu(null);
        }}
      >
        <SheetContent
          side="bottom"
          className="z-[80] max-h-[72dvh] gap-0 rounded-t-2xl border-[#FF275E]/30 bg-[#111827] p-0 text-white"
        >
          <SheetHeader className="border-b border-white/10 px-4 py-3">
            <SheetTitle className="text-white">{menu?.title}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {menu?.items.map((item) => (
              <button
                key={`${item.label}-${item.shortcut ?? ""}`}
                type="button"
                className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm text-white hover:bg-white/10"
                onClick={item.onSelect}
              >
                {item.label}
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <DragOverlay>
        {dragged ? (
          <div className="w-[78px] opacity-90">
            <CardFace card={dragged} />
          </div>
        ) : null}
      </DragOverlay>

      <AttachmentViewer
        open={!!viewer && (viewer.kind === "evolution" || viewer.kind === "energy" || viewer.kind === "tools")}
        title={viewer?.title ?? "Attachments"}
        description="Tap a card for actions."
        cards={viewerCards}
        selectedId={selectedId}
        onOpenChange={(open) => {
          if (!open) setViewer(null);
        }}
        onInspect={(card) => {
          tapCard({ ...card, faceDown: false });
        }}
        onMenu={(event, card) => cardMenu(event, card)}
      />

      <Dialog open={prizeModalOpen} onOpenChange={setPrizeModalOpen}>
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] flex-col overflow-hidden border border-[#FF275E]/30 bg-[#111827] text-white">
          <DialogHeader className="shrink-0">
            <DialogTitle className="text-white">Prizes ({prizeCount})</DialogTitle>
            <DialogDescription className="text-[#A6B0C2]">Tap a card for actions.</DialogDescription>
          </DialogHeader>
          <div className="flex">
            <Button
              size="sm"
              variant={showPrizes ? "outline" : "default"}
              className={
                showPrizes
                  ? "border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  : "bg-[#FF275E] text-white hover:bg-[#FF275E]/85"
              }
              onClick={() => setShowPrizes((current) => !current)}
            >
              {showPrizes ? "Hide" : "Show"}
            </Button>
          </div>
          <div className="grid grid-cols-3 grid-rows-2 gap-2">
            {Array.from({ length: 6 }, (_, index) => {
              const card = state.zones.prizes[index];
              if (!card) {
                return (
                  <div
                    key={`prize-empty-${index}`}
                    className="aspect-[245/342] rounded-[8px] bg-[#080D18]/55 ring-1 ring-white/10"
                  />
                );
              }
              const prize = { ...card, faceDown: showPrizes ? false : card.faceDown };
              return (
                <PlayCardView
                  key={card.instanceId}
                  card={prize}
                  hideAttachments
                  enableDrag={false}
                  className="w-full"
                  selected={selectedId === card.instanceId}
                  onSelect={() => tapCard(prize, "prizes")}
                  onMenu={(event) => cardMenu(event, prize, "prizes")}
                />
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!viewer && viewer.kind !== "evolution" && viewer.kind !== "energy" && viewer.kind !== "tools"}
        onOpenChange={(open) => !open && setViewer(null)}
      >
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] flex-col overflow-hidden border border-[#FF275E]/30 bg-[#111827] text-white">
          <DialogHeader className="shrink-0">
            <DialogTitle className="text-white">{viewer?.title ?? "Cards"}</DialogTitle>
            <DialogDescription className="text-[#A6B0C2]">Tap a card for actions.</DialogDescription>
          </DialogHeader>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant={sortedViewer ? "outline" : "default"}
              className={sortedViewer ? "border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white" : "bg-[#FF275E] text-white hover:bg-[#FF275E]/85"}
              onClick={() => setSortedViewer(false)}
            >
              Natural
            </Button>
            <Button
              size="sm"
              variant={sortedViewer ? "default" : "outline"}
              className={sortedViewer ? "bg-[#FF275E] text-white hover:bg-[#FF275E]/85" : "border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"}
              onClick={() => setSortedViewer(true)}
            >
              Sorted
            </Button>
          </div>
          <div className="grid min-h-0 flex-1 touch-pan-y grid-cols-3 content-start gap-2 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
            {viewerCards.map((card) => (
              <PlayCardView
                key={card.instanceId}
                card={{ ...card, faceDown: false }}
                hideAttachments
                enableDrag={false}
                className="w-full"
                selected={selectedId === card.instanceId}
                onSelect={() => tapCard({ ...card, faceDown: false })}
                onMenu={(event) => cardMenu(event, { ...card, faceDown: false })}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!prompt} onOpenChange={(open) => !open && setPrompt(null)}>
        <DialogContent className="border border-[#FF275E]/30 bg-[#111827] text-white">
          <DialogHeader>
            <DialogTitle className="text-white">{prompt?.title}</DialogTitle>
            <DialogDescription className="text-[#A6B0C2]">{prompt?.label}</DialogDescription>
          </DialogHeader>
          <Input
            type="number"
            min={0}
            value={promptValue}
            onValueChange={setPromptValue}
            className="border-white/20 bg-[#0B1220] text-white"
          />
          <DialogFooter className="border-[#FF275E]/20 bg-[#0B1220]">
            <Button
              className="bg-[#FF275E] text-white hover:bg-[#FF275E]/85"
              onClick={() => {
                const value = Number(promptValue);
                if (!Number.isFinite(value)) return;
                prompt?.onSubmit(value);
                setPrompt(null);
              }}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PlayGuideDialog open={guideOpen} onOpenChange={setGuideOpen} layout="mobile" />

      <CoinFlipDialog
        open={coinFlipOpen}
        result={state.coin}
        flipKey={coinFlipKey}
        onOpenChange={setCoinFlipOpen}
        onFlip={runCoinFlip}
      />

      <CardDetailsDialog
        card={detailsCard}
        open={!!detailsCard}
        entry="playtest"
        onOpenChange={(open) => {
          if (!open) setDetailsCard(null);
        }}
      />
    </DndContext>
  );
}
