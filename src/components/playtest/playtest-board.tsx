"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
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
import { ArrowLeft, BookOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { CardDetailsDialog } from "@/components/deck-builder/card-details-dialog";
import { CoinFlipDialog } from "@/components/playtest/coin-flip-dialog";
import { PlayGuideDialog } from "@/components/playtest/play-guide-dialog";
import { PlayDeckSwitcher } from "@/components/playtest/play-deck-switcher";
import {
  CardFace,
  EmptySlotMark,
  NightJokerBrand,
  PlayCardView,
  ZoneSlot,
} from "@/components/playtest/playmat-ui";
import { AttachmentViewer, PokemonCardStack } from "@/components/playtest/pokemon-attachments";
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
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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

export function PlaytestBoard({ deckId }: { deckId: string }) {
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
  const [coinFlipOpen, setCoinFlipOpen] = useState(false);
  const [coinFlipKey, setCoinFlipKey] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [trainerTypes, setTrainerTypes] = useState<Record<string, string> | null>(null);
  const [loadedDeckId, setLoadedDeckId] = useState(deckId);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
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
      { label: "To Table", shortcut: "x", onSelect: () => applyMove(card.instanceId, "table") },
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

  function zoneMenu(event: MouseEvent, title: string, zone: ZoneId) {
    const items: MenuItem[] = [
      {
        label: "View All",
        onSelect: () => {
          setViewer({ title, kind: "zone", zone });
          setMenu(null);
        },
      },
    ];
    if (zone === "prizes") {
      items.unshift({
        label: showPrizes ? "Hide Prizes" : "Show Prizes",
        onSelect: () => {
          setShowPrizes((current) => !current);
          setMenu(null);
        },
      });
    }
    openMenu(event, {
      x: 0,
      y: 0,
      title,
      items,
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
        setHandDiscardRemaining(null);
        setCoinFlipOpen(false);
        setGuideOpen(false);
        return;
      }
      if (viewer || prompt || detailsCard || handDiscardRemaining || coinFlipOpen || guideOpen) return;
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
  }, [state, selectedId, viewer, prompt, detailsCard, handDiscardRemaining, coinFlipOpen, guideOpen, applyMove]);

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
  const prizeGroups = [0, 1, 2].map((group) => state.zones.prizes.slice(group * 2, group * 2 + 2));
  const active = state.zones.active[0];
  const stadium = state.zones.stadium[0];
  const discardTop = state.zones.discard.at(-1);
  const tableCards = state.zones.table;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="flex h-full min-h-0 flex-col overflow-auto bg-[#080D18] text-white" onClick={() => setMenu(null)}>
        <div className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-[#FF275E]/25 bg-[#0B1220] px-3 py-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10 hover:text-white"
            nativeButton={false}
            render={<Link href={`/decks/${deck.id}`} />}
          >
            <ArrowLeft className="size-3.5" />
            Back to Deck
          </Button>
          <Button size="sm" className="bg-[#FF275E] text-white hover:bg-[#FF275E]/85" onClick={startFresh}>
            New Game
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={() => {
              apply(resetGame(state));
              setSelectedId(null);
              setPending(null);
              setShowPrizes(false);
              setHandDiscardRemaining(null);
              setCoinFlipOpen(false);
              setGuideOpen(false);
            }}
          >
            Reset
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={runMulligan}
          >
            Mulligan
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={() => setGuideOpen(true)}
          >
            <BookOpen className="size-3.5" />
            Guide
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={runCoinFlip}
          >
            Flip Coin
          </Button>
          {state.coin ? <span className="text-xs font-medium capitalize text-[#A6B0C2]">{state.coin}</span> : null}
          {state.mulligans > 0 ? (
            <span className="text-xs font-medium text-[#A6B0C2]">
              {state.mulligans} mulligan{state.mulligans === 1 ? "" : "s"}
            </span>
          ) : null}
          <PlayDeckSwitcher currentDeckId={deck.id} currentDeckName={deck.name} />
        </div>

        {pending ? (
          <div className="border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
            Select a Pokémon in Active or Bench to {pending}. Esc to cancel.
          </div>
        ) : handDiscardRemaining ? (
          <div className="border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
            Tap {handDiscardRemaining} card{handDiscardRemaining === 1 ? "" : "s"} in your hand to discard. Esc to cancel.
          </div>
        ) : state.awaitingMulligan ? (
          <div className="flex items-center gap-3 border-b border-[#FF275E]/30 bg-[#FF275E]/10 px-3 py-1.5 text-xs text-[#FFD0DC]">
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

        <div className="mx-auto flex w-full max-w-[1680px] flex-col items-center gap-3 p-3">
          <div className="relative aspect-[16/9] w-[min(100%,max(980px,calc((100svh-292px)*16/9)))] shrink-0 overflow-hidden rounded-[28px]">
            <Image src="/nightjoker/playmat-bg.jpg" alt="" fill sizes="1680px" className="pointer-events-none object-cover object-center" priority />
            <div className="pointer-events-none absolute inset-0 bg-[#080D18]/18" />

            <div className="absolute top-[3.2%] left-[2.4%] z-10">
              <NightJokerBrand />
            </div>

            <div className="absolute top-[13.5%] bottom-[4%] left-[1.8%] z-10 flex w-[13.2%] flex-col">
              <ZoneSlot
                id="prizes"
                accent="plain"
                className="h-full min-h-0 justify-start gap-[2.4%] border-0 bg-transparent p-0 shadow-none"
                onMenu={(event) => zoneMenu(event, "Prizes", "prizes")}
              >
                <div className="flex w-full shrink-0 items-center justify-center gap-1.5">
                  <p className="text-center text-[10px] font-semibold tracking-[0.18em] text-white">
                    {prizeCount} PRIZES
                  </p>
                  <button
                    type="button"
                    className="text-[9px] font-semibold tracking-[0.12em] text-[#FFD0DC] uppercase"
                    onClick={(event) => {
                      event.stopPropagation();
                      setShowPrizes((current) => !current);
                    }}
                  >
                    {showPrizes ? "Hide" : "Show"}
                  </button>
                </div>
                {prizeGroups.map((group, index) => (
                  <div
                    key={index}
                    className="relative mx-auto flex min-h-0 w-full flex-1 flex-col rounded-[16px] border border-[#FF275E] bg-[#080D18]/28 shadow-[0_0_14px_rgba(255,39,94,0.28)]"
                  >
                    <div className="relative min-h-0 flex-1">
                      {group.length ? (
                        group.map((card, cardIndex) => {
                          const prize = { ...card, faceDown: showPrizes ? false : card.faceDown };
                          return (
                            <div
                              key={card.instanceId}
                              className="absolute top-[2%] w-[64%]"
                              style={{ left: `${cardIndex * 34}%`, zIndex: cardIndex + 1 }}
                            >
                              <PlayCardView
                                card={prize}
                                className="w-full"
                                selected={selectedId === card.instanceId}
                                onSelect={() => {
                                  setSelectedId(card.instanceId);
                                  if (prize.faceDown) apply(flipCard(state, card.instanceId));
                                  else applyMove(card.instanceId, "hand");
                                }}
                                onMenu={(event) => cardMenu(event, prize, "prizes")}
                              />
                            </div>
                          );
                        })
                      ) : (
                        <EmptySlotMark />
                      )}
                    </div>
                    <p className="pb-1 text-center text-[8px] font-semibold tracking-[0.16em] text-white uppercase">
                      Prize Card
                    </p>
                  </div>
                ))}
              </ZoneSlot>
            </div>

            <div className="absolute top-[13.5%] left-[16.8%] z-10 w-[13.4%]">
              <ZoneSlot
                id="stadium"
                brackets
                accent="plain"
                className="aspect-[5/7] w-full border-0 bg-[#080D18]/18 p-0 shadow-none"
                onMenu={(event) => zoneMenu(event, "Stadium", "stadium")}
              >
                {stadium ? (
                  <PlayCardView
                    card={stadium}
                    className="h-full w-full"
                    selected={selectedId === stadium.instanceId}
                    onSelect={() => setSelectedId(stadium.instanceId)}
                    onMenu={(event) => cardMenu(event, stadium, "stadium")}
                    onDoubleClick={(event) => cardMenu(event, stadium, "stadium")}
                  />
                ) : (
                  <EmptySlotMark label="Stadium" icon="stadium" />
                )}
              </ZoneSlot>
            </div>

            <div className="absolute top-[5.5%] left-1/2 z-10 w-[14.8%] -translate-x-1/2">
              <ZoneSlot
                id="active"
                accent="magenta"
                className="aspect-[5/7] w-full overflow-visible bg-[#080D18]/28 p-0"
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
                      setSelectedId(active.instanceId);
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
                  <EmptySlotMark label="Active Pokémon" />
                )}
              </ZoneSlot>
            </div>

            <div className="absolute right-[2.4%] bottom-[1.4%] z-10 flex w-[12.2%] flex-col gap-3">
              <ZoneSlot
                id="deck"
                accent="cyan"
                className="aspect-[5/7] w-full overflow-hidden bg-[#080D18]/28 p-0"
                onMenu={deckMenu}
                onClick={deckMenu}
              >
                {state.zones.deck.length ? (
                  <div className="relative h-full w-full">
                    <span className="absolute inset-[3%] block opacity-55">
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
                  <EmptySlotMark label="Deck" icon="deck" />
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#080D18]/70 px-1 py-1 text-center">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-white">
                    DECK ({state.zones.deck.length})
                  </p>
                  <button
                    type="button"
                    className="pointer-events-auto text-[10px] text-[#00E5FF]"
                    onClick={(event) => {
                      event.stopPropagation();
                      setViewer({ title: "Deck", kind: "deck" });
                    }}
                  >
                    Inspect
                  </button>
                </div>
              </ZoneSlot>

              <ZoneSlot
                id="discard"
                accent="cyan"
                className="aspect-[5/7] w-full overflow-hidden bg-[#080D18]/28 p-0"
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
                  <EmptySlotMark label="Discard Pile" icon="discard" />
                )}
                <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#080D18]/70 py-1 text-center text-[10px] font-semibold tracking-[0.16em] text-white">
                  {discardTop ? `DISCARD PILE (${state.zones.discard.length})` : `(${state.zones.discard.length})`}
                </p>
              </ZoneSlot>
            </div>

            <div className="absolute top-[11%] right-[16.6%] left-[58.2%] z-10 h-[42%]">
              <ZoneSlot
                id="table"
                accent="plain"
                className="h-full w-full items-center justify-center overflow-auto rounded-[18px] border-0 bg-[#0B1220]/28 p-2 shadow-none"
                onMenu={(event) => zoneMenu(event, "Play Area", "table")}
              >
                {tableCards.length ? (
                  <div className="flex h-full w-full flex-wrap content-center items-center justify-center gap-2">
                    {tableCards.map((card) => (
                      <PlayCardView
                        key={card.instanceId}
                        card={card}
                        className="aspect-[245/342] h-[46%] w-auto"
                        selected={selectedId === card.instanceId}
                        onSelect={() => {
                          if (resolveTarget(card.instanceId)) return;
                          setSelectedId(card.instanceId);
                        }}
                        onMenu={(event) => cardMenu(event, card, "table")}
                        onDoubleClick={(event) => cardMenu(event, card, "table")}
                      />
                    ))}
                  </div>
                ) : null}
              </ZoneSlot>
            </div>

            <div className="absolute right-[16.2%] bottom-[1.4%] left-[16.2%] z-10">
              <ZoneSlot id="bench" accent="plain" className="border-0 bg-transparent p-0 shadow-none">
                <div className="grid w-full grid-cols-5 gap-[2.4%]">
                  {Array.from({ length: 5 }, (_, index) => {
                    const card = benchCardAt(state, index);
                    return (
                      <ZoneSlot
                        key={index}
                        id={`bench-slot:${index}`}
                        accent="plain"
                        className="aspect-[5/7] overflow-visible border-white/75 bg-[#080D18]/22 p-0"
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
                              setSelectedId(card.instanceId);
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
                        ) : index === 2 ? (
                          <p className="pointer-events-none absolute inset-x-0 bottom-[10%] text-center text-[11px] font-semibold tracking-[0.18em] text-white">
                            Bench
                          </p>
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
            accent="plain"
            className="w-[min(100%,max(980px,calc((100svh-292px)*16/9)))] shrink-0 items-stretch rounded-2xl bg-[#0B1220]/92 px-3 py-2"
            onMenu={handMenu}
          >
            <div className="mb-2 flex w-full items-center gap-2">
              <button
                type="button"
                className="text-[11px] font-semibold tracking-[0.16em] text-white"
                onClick={handMenu}
                onContextMenu={handMenu}
              >
                HAND ({state.zones.hand.length})
              </button>
              <button
                type="button"
                className={cn("ml-auto text-[11px]", sortedHand ? "text-[#A6B0C2]" : "text-[#00E5FF]")}
                onClick={() => setSortedHand(false)}
              >
                Natural
              </button>
              <button
                type="button"
                className={cn("text-[11px]", sortedHand ? "text-[#00E5FF]" : "text-[#A6B0C2]")}
                onClick={() => setSortedHand(true)}
              >
                Sorted
              </button>
            </div>
            <div className="flex min-h-[176px] w-full items-end gap-3 overflow-x-auto pb-2">
              {handCards.map((card) => (
                <PlayCardView
                  key={card.instanceId}
                  card={card}
                  hoverGrow
                  className="w-[108px]"
                  selected={selectedId === card.instanceId}
                  onSelect={() => {
                    if (handDiscardRemaining) {
                      discardFromHand(card.instanceId);
                      return;
                    }
                    setSelectedId(card.instanceId);
                  }}
                  onMenu={(event) => cardMenu(event, card, "hand")}
                />
              ))}
            </div>
          </ZoneSlot>
        </div>
      </div>

      <DropdownMenu
        open={!!menu}
        modal={false}
        onOpenChange={(open) => {
          if (!open) setMenu(null);
        }}
      >
        <DropdownMenuTrigger
          className="pointer-events-none fixed size-px opacity-0"
          style={{ left: menu?.x ?? 0, top: menu?.y ?? 0 }}
          tabIndex={-1}
        />
        <DropdownMenuContent align="start" className="z-[80] max-h-[min(24rem,var(--available-height))] w-auto min-w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{menu?.title}</DropdownMenuLabel>
            {menu?.items.map((item) => (
              <DropdownMenuItem
                key={`${item.label}-${item.shortcut ?? ""}`}
                onClick={item.onSelect}
              >
                {item.label}
                {item.shortcut ? <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DragOverlay>
        {dragged ? (
          <div className="w-[92px] opacity-90">
            <CardFace card={dragged} />
          </div>
        ) : null}
      </DragOverlay>

      <AttachmentViewer
        open={!!viewer && (viewer.kind === "evolution" || viewer.kind === "energy" || viewer.kind === "tools")}
        title={viewer?.title ?? "Attachments"}
        description="Click a card to inspect it. Right-click to detach or move it."
        cards={viewerCards}
        selectedId={selectedId}
        onOpenChange={(open) => {
          if (!open) setViewer(null);
        }}
        onInspect={(card) => {
          setViewer(null);
          setSelectedId(card.instanceId);
          setDetailsCard(card.card);
        }}
        onMenu={(event, card) => cardMenu(event, card)}
      />

      <Dialog
        open={!!viewer && viewer.kind !== "evolution" && viewer.kind !== "energy" && viewer.kind !== "tools"}
        onOpenChange={(open) => !open && setViewer(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-hidden border border-[#FF275E]/30 bg-[#111827] text-white sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-white">{viewer?.title ?? "Cards"}</DialogTitle>
            <DialogDescription className="text-[#A6B0C2]">Right-click a card to move it.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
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
          <div className="grid max-h-[60vh] grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6 md:grid-cols-8">
            {viewerCards.map((card) => (
              <PlayCardView
                key={card.instanceId}
                card={{ ...card, faceDown: false }}
                hideAttachments
                className="w-full"
                selected={selectedId === card.instanceId}
                onSelect={() => setSelectedId(card.instanceId)}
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

      <PlayGuideDialog open={guideOpen} onOpenChange={setGuideOpen} layout="desktop" />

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
