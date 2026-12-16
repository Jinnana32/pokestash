import type { CardWithSet, DeckCardWithCard } from "@/lib/types/database";

import type { CardLocation, PlayCard, PlayState, Rng, ZoneId } from "./types";
import { ZONE_IDS } from "./types";

const OPENING_HAND = 7;
const PRIZE_COUNT = 6;
export const BENCH_SIZE = 5;

export function isPokemon(card: CardWithSet) {
  return /pok[eé]mon/i.test(card.supertype);
}

export function isBasicPokemon(card: CardWithSet) {
  if (!isPokemon(card)) return false;
  const subtypes = card.subtypes ?? [];
  if (subtypes.some((value) => /^basic$/i.test(value))) return true;
  if (subtypes.some((value) => /stage|restored|legend|vmax|vstar/i.test(value))) {
    return false;
  }
  return !card.evolves_from;
}

export function isEnergy(card: CardWithSet) {
  return /energy/i.test(card.supertype) || /\benergy$/i.test(card.name);
}

export function isStadium(card: CardWithSet) {
  return (card.subtypes ?? []).some((value) => /stadium/i.test(value));
}

export function isTool(card: CardWithSet) {
  return (card.subtypes ?? []).some((value) => /tool/i.test(value));
}

export function tableMoveError(card: CardWithSet): string | null {
  if (isPokemon(card)) return "Pokémon go in Active or on the Bench.";
  if (isTool(card)) return "Attach a Pokémon Tool to a Pokémon.";
  if (isEnergy(card)) return "Attach Energy to a Pokémon.";
  if (isStadium(card)) return "Stadium cards go in the Stadium zone.";
  return null;
}

function emptyZones(): PlayState["zones"] {
  return {
    deck: [],
    hand: [],
    prizes: [],
    active: [],
    bench: [],
    stadium: [],
    discard: [],
    lostZone: [],
    table: [],
  };
}

function cloneCard(card: PlayCard): PlayCard {
  return {
    ...card,
    attached: card.attached.map(cloneCard),
    evolution: card.evolution.map(cloneCard),
  };
}

function cloneState(state: PlayState): PlayState {
  const zones = emptyZones();
  for (const zone of ZONE_IDS) {
    zones[zone] = state.zones[zone].map(cloneCard);
  }
  return { ...state, zones };
}

function makeInstance(card: CardWithSet, index: number, faceDown = false): PlayCard {
  return {
    instanceId: `${card.id}#${index}`,
    card,
    faceDown,
    damage: 0,
    marker: false,
    attached: [],
    evolution: [],
  };
}

export function expandDeck(rows: DeckCardWithCard[]): PlayCard[] {
  const cards: PlayCard[] = [];
  let index = 0;
  for (const row of rows) {
    for (let copy = 0; copy < row.quantity; copy += 1) {
      cards.push(makeInstance(row.cards, index));
      index += 1;
    }
  }
  return cards;
}

export function shuffle<T>(items: T[], rng: Rng = Math.random): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function takeTop(zone: PlayCard[], count: number) {
  return {
    taken: zone.slice(0, count),
    rest: zone.slice(count),
  };
}

function resetBoardFields(card: PlayCard): PlayCard {
  return {
    ...card,
    faceDown: false,
    damage: 0,
    marker: false,
    benchSlot: undefined,
    attached: card.attached.map(resetBoardFields),
    evolution: card.evolution.map(resetBoardFields),
  };
}

export function benchCardAt(state: PlayState, slot: number): PlayCard | null {
  const marked = state.zones.bench.find((card) => card.benchSlot === slot);
  if (marked) return marked;
  const claimed = new Set(
    state.zones.bench.flatMap((card) => (card.benchSlot == null ? [] : [card.benchSlot])),
  );
  let cursor = 0;
  for (const card of state.zones.bench) {
    if (card.benchSlot != null) continue;
    while (claimed.has(cursor)) cursor += 1;
    if (cursor === slot) return card;
    claimed.add(cursor);
    cursor += 1;
  }
  return null;
}

export function firstEmptyBenchSlot(state: PlayState): number | null {
  for (let slot = 0; slot < BENCH_SIZE; slot += 1) {
    if (!benchCardAt(state, slot)) return slot;
  }
  return null;
}

export function locateCard(state: PlayState, instanceId: string): CardLocation | null {
  for (const zone of ZONE_IDS) {
    const index = state.zones[zone].findIndex((card) => card.instanceId === instanceId);
    if (index >= 0) return { zone, index };
    for (const parent of state.zones[zone]) {
      const attached = parent.attached.findIndex((card) => card.instanceId === instanceId);
      if (attached >= 0) {
        return { zone, index: attached, parentId: parent.instanceId, slot: "attached" };
      }
      const evolution = parent.evolution.findIndex((card) => card.instanceId === instanceId);
      if (evolution >= 0) {
        return { zone, index: evolution, parentId: parent.instanceId, slot: "evolution" };
      }
    }
  }
  return null;
}

export function getCard(state: PlayState, instanceId: string): PlayCard | null {
  const location = locateCard(state, instanceId);
  if (!location) return null;
  if (!location.parentId) return state.zones[location.zone][location.index] ?? null;
  const parent = state.zones[location.zone].find((card) => card.instanceId === location.parentId);
  if (!parent || !location.slot) return null;
  return parent[location.slot][location.index] ?? null;
}

function removeLocated(state: PlayState, location: CardLocation): PlayCard | null {
  if (!location.parentId) {
    const [removed] = state.zones[location.zone].splice(location.index, 1);
    return removed ?? null;
  }
  const parent = state.zones[location.zone].find((card) => card.instanceId === location.parentId);
  if (!parent || !location.slot) return null;
  const [removed] = parent[location.slot].splice(location.index, 1);
  return removed ?? null;
}

function insertCard(state: PlayState, zone: ZoneId, card: PlayCard, index?: number) {
  const prepared =
    zone === "prizes" || zone === "deck"
      ? { ...resetBoardFields(card), faceDown: true }
      : resetBoardFields(card);
  if (zone === "bench") {
    const slot = index ?? firstEmptyBenchSlot(state);
    if (slot == null || slot < 0 || slot >= BENCH_SIZE || benchCardAt(state, slot)) return;
    state.zones.bench.push({ ...prepared, benchSlot: slot });
    return;
  }
  if (index == null || index >= state.zones[zone].length) {
    state.zones[zone].push(prepared);
    return;
  }
  state.zones[zone].splice(Math.max(0, index), 0, prepared);
}

export function handHasBasic(state: PlayState) {
  return state.zones.hand.some((card) => isBasicPokemon(card.card));
}

function dealOpening(cards: PlayCard[], rng: Rng): PlayState {
  const deck = shuffle(cards.map(cloneCard), rng).map((card) => ({
    ...resetBoardFields(card),
    faceDown: true,
  }));
  const handTake = takeTop(deck, Math.min(OPENING_HAND, deck.length));
  const prizeTake = takeTop(handTake.rest, Math.min(PRIZE_COUNT, handTake.rest.length));
  const state: PlayState = {
    zones: {
      ...emptyZones(),
      deck: prizeTake.rest,
      hand: handTake.taken.map((card) => ({ ...card, faceDown: false })),
      prizes: prizeTake.taken.map((card) => ({ ...card, faceDown: true })),
    },
    turn: 0,
    vstarUsed: false,
    gxUsed: false,
    coin: null,
    mulligans: 0,
    awaitingMulligan: false,
    openingKept: false,
  };
  state.awaitingMulligan = !handHasBasic(state);
  state.openingKept = !state.awaitingMulligan;
  return state;
}

function deckHasBasic(state: PlayState) {
  return [...state.zones.hand, ...state.zones.prizes, ...state.zones.deck].some((card) =>
    isBasicPokemon(card.card),
  );
}

function resolveOpening(state: PlayState, rng: Rng): PlayState {
  let next = state;
  let mulligans = 0;
  while (!handHasBasic(next) && deckHasBasic(next) && mulligans < 50) {
    next = mulligan(next, rng);
    mulligans = next.mulligans;
  }
  return { ...next, awaitingMulligan: false, openingKept: true };
}

export function startGame(rows: DeckCardWithCard[], rng: Rng = Math.random): PlayState {
  return resolveOpening(dealOpening(expandDeck(rows), rng), rng);
}

export function resetGame(state: PlayState, rng: Rng = Math.random): PlayState {
  const all: PlayCard[] = [];
  for (const zone of ZONE_IDS) {
    for (const card of state.zones[zone]) {
      all.push(card, ...card.attached, ...card.evolution);
    }
  }
  return resolveOpening(dealOpening(all, rng), rng);
}

export function mulligan(state: PlayState, rng: Rng = Math.random): PlayState {
  const next = cloneState(state);
  const pooled = [
    ...next.zones.hand,
    ...next.zones.prizes,
    ...next.zones.deck,
  ].map((card) => ({ ...resetBoardFields(card), faceDown: true }));
  const redealt = dealOpening(pooled, rng);
  return {
    ...redealt,
    mulligans: state.mulligans + 1,
  };
}

export function keepOpening(state: PlayState): PlayState {
  return { ...state, awaitingMulligan: false, openingKept: true };
}

export function shuffleDeck(state: PlayState, rng: Rng = Math.random): PlayState {
  const next = cloneState(state);
  next.zones.deck = shuffle(next.zones.deck, rng);
  return next;
}

export function draw(state: PlayState, count = 1): PlayState {
  const next = cloneState(state);
  const drawn = takeTop(next.zones.deck, Math.max(0, count));
  next.zones.deck = drawn.rest;
  next.zones.hand.push(...drawn.taken.map((card) => ({ ...card, faceDown: false })));
  return next;
}

export function shuffleHandIntoDeckAndDraw(state: PlayState, count = 1, rng: Rng = Math.random): PlayState {
  const next = cloneState(state);
  const recycled = next.zones.hand.map((card) => ({ ...resetBoardFields(card), faceDown: true }));
  next.zones.hand = [];
  next.zones.deck = shuffle([...next.zones.deck, ...recycled], rng);
  return draw(next, count);
}

export function putHandOnBottomAndDraw(state: PlayState, count = 1, rng: Rng = Math.random): PlayState {
  const next = cloneState(state);
  const recycled = shuffle(
    next.zones.hand.map((card) => ({ ...resetBoardFields(card), faceDown: true })),
    rng,
  );
  next.zones.hand = [];
  next.zones.deck = [...next.zones.deck, ...recycled];
  return draw(next, count);
}

export function moveTop(
  state: PlayState,
  from: ZoneId,
  to: ZoneId,
): PlayState {
  const next = cloneState(state);
  const card = next.zones[from].shift();
  if (!card) return state;
  insertCard(next, to, card);
  return next;
}

export function moveCard(
  state: PlayState,
  instanceId: string,
  to: ZoneId,
  index?: number,
): PlayState {
  const next = cloneState(state);
  const location = locateCard(next, instanceId);
  if (!location) return state;
  const card = removeLocated(next, location);
  if (!card) return state;
  const flatten = to === "hand" || to === "discard" || to === "lostZone" || to === "prizes" || to === "table" || to === "deck";
  if (flatten && (card.attached.length || card.evolution.length)) {
    const extras = [...card.attached, ...card.evolution];
    card.attached = [];
    card.evolution = [];
    insertCard(next, to, card, index);
    for (const extra of extras) insertCard(next, to, extra);
    return next;
  }
  insertCard(next, to, card, index);
  return next;
}

export type MoveAttempt = { state: PlayState; error?: string };

export function swapActiveAndBench(state: PlayState, benchId: string): PlayState {
  const next = cloneState(state);
  const benchIndex = next.zones.bench.findIndex((card) => card.instanceId === benchId);
  const active = next.zones.active[0];
  const bench = next.zones.bench[benchIndex];
  if (benchIndex < 0 || !bench) return state;
  const slot = bench.benchSlot ?? benchIndex;
  if (!active) {
    next.zones.bench.splice(benchIndex, 1);
    next.zones.active.push({ ...bench, benchSlot: undefined });
    return next;
  }
  next.zones.active[0] = { ...bench, benchSlot: undefined };
  next.zones.bench[benchIndex] = { ...active, benchSlot: slot };
  return next;
}

export function placeStadium(state: PlayState, instanceId: string): MoveAttempt {
  const card = getCard(state, instanceId);
  if (!card) return { state, error: "That card is no longer in play." };
  if (!isStadium(card.card)) return { state, error: "Only a Stadium card can go in the Stadium zone." };
  let next = state;
  for (const current of state.zones.stadium) {
    if (current.instanceId !== instanceId) next = moveCard(next, current.instanceId, "discard");
  }
  return { state: moveCard(next, instanceId, "stadium") };
}

export function tryMoveCard(
  state: PlayState,
  instanceId: string,
  to: ZoneId,
  benchSlot?: number,
): MoveAttempt {
  const location = locateCard(state, instanceId);
  const card = getCard(state, instanceId);
  if (!location || !card) return { state, error: "That card is no longer in play." };

  if (to === "stadium") return placeStadium(state, instanceId);

  if (to === "bench") {
    const alreadyBenched = location.zone === "bench" && !location.parentId;
    const currentSlot = alreadyBenched ? (card.benchSlot ?? location.index) : null;
    const slot = benchSlot ?? (alreadyBenched ? currentSlot : firstEmptyBenchSlot(state));
    if (!alreadyBenched && state.zones.bench.length >= BENCH_SIZE) {
      return { state, error: "The Bench already has 5 Pokémon." };
    }
    if (!isPokemon(card.card)) return { state, error: "Only a Pokémon can go on the Bench." };
    if (location.zone === "hand" && !isBasicPokemon(card.card)) {
      return { state, error: "Play a Basic Pokémon, or Evolve onto one already in play." };
    }
    if (slot == null || slot < 0 || slot >= BENCH_SIZE) {
      return { state, error: "The Bench already has 5 Pokémon." };
    }
    const occupant = benchCardAt(state, slot);
    if (occupant && occupant.instanceId !== instanceId) {
      return { state, error: "That Bench slot is occupied." };
    }
    if (alreadyBenched && currentSlot === slot) return { state };
    return { state: moveCard(state, instanceId, "bench", slot) };
  }

  if (location.zone === to && !location.parentId) return { state };

  if (to === "table") {
    const error = tableMoveError(card.card);
    if (error) return { state, error };
  }

  if (to === "active") {
    if (!isPokemon(card.card)) return { state, error: "Only a Pokémon can go in the Active spot." };
    if (location.zone === "hand" && !isBasicPokemon(card.card)) {
      return { state, error: "Play a Basic Pokémon, or Evolve onto one already in play." };
    }
    if (state.zones.active[0] && location.zone === "bench" && !location.parentId) {
      return { state: swapActiveAndBench(state, instanceId) };
    }
    if (state.zones.active.length && location.zone !== "active") {
      return { state, error: "Active is occupied. Move that Pokémon to the Bench first." };
    }
  }

  return { state: moveCard(state, instanceId, to) };
}

export function shuffleIntoDeck(
  state: PlayState,
  instanceId: string,
  rng: Rng = Math.random,
): PlayState {
  return shuffleDeck(moveCard(state, instanceId, "deck"), rng);
}

export function moveToTopOrBottom(
  state: PlayState,
  instanceId: string,
  edge: "top" | "bottom",
): PlayState {
  return moveCard(state, instanceId, "deck", edge === "top" ? 0 : undefined);
}

export function switchWithTopOfDeck(state: PlayState, instanceId: string): PlayState {
  const next = cloneState(state);
  const location = locateCard(next, instanceId);
  const top = next.zones.deck[0];
  if (!location || location.parentId || !top) return state;
  const current = next.zones[location.zone][location.index];
  next.zones.deck[0] = { ...resetBoardFields(current), faceDown: true };
  next.zones[location.zone][location.index] = { ...resetBoardFields(top), faceDown: false };
  return next;
}

export function canAttachToPokemon(card: CardWithSet) {
  return isEnergy(card) || isTool(card);
}

export function tryAttachCard(
  state: PlayState,
  instanceId: string,
  targetId: string,
): MoveAttempt {
  const source = getCard(state, instanceId);
  if (!source) return { state, error: "That card is no longer in play." };
  if (isPokemon(source.card) || canAttachToPokemon(source.card)) {
    return { state: attachCard(state, instanceId, targetId) };
  }
  return { state, error: "Only a Pokémon Tool can attach to a Pokémon." };
}

export function attachCard(
  state: PlayState,
  instanceId: string,
  targetId: string,
): PlayState {
  if (instanceId === targetId) return state;
  const source = getCard(state, instanceId);
  if (source && isPokemon(source.card)) {
    return evolveOnto(state, instanceId, targetId);
  }
  if (!source || !canAttachToPokemon(source.card)) return state;
  const next = cloneState(state);
  const targetLocation = locateCard(next, targetId);
  if (!targetLocation || targetLocation.parentId) return state;
  if (targetLocation.zone !== "active" && targetLocation.zone !== "bench") return state;
  const location = locateCard(next, instanceId);
  if (!location) return state;
  const card = removeLocated(next, location);
  const target = next.zones[targetLocation.zone].find((row) => row.instanceId === targetId);
  if (!card || !target) return state;
  target.attached.push(resetBoardFields(card));
  return next;
}

export function evolveOnto(
  state: PlayState,
  instanceId: string,
  targetId: string,
): PlayState {
  if (instanceId === targetId) return state;
  const next = cloneState(state);
  const targetLocation = locateCard(next, targetId);
  if (!targetLocation || targetLocation.parentId) return state;
  if (targetLocation.zone !== "active" && targetLocation.zone !== "bench") return state;
  const location = locateCard(next, instanceId);
  if (!location) return state;
  const evolving = removeLocated(next, location);
  const targetIndex = next.zones[targetLocation.zone].findIndex(
    (row) => row.instanceId === targetId,
  );
  const target = next.zones[targetLocation.zone][targetIndex];
  if (!evolving || !target) return state;
  next.zones[targetLocation.zone][targetIndex] = {
    ...resetBoardFields(evolving),
    benchSlot: target.benchSlot,
    damage: target.damage,
    marker: target.marker,
    attached: target.attached,
    evolution: [...target.evolution, { ...target, attached: [], evolution: [], benchSlot: undefined }],
  };
  return next;
}

function updateTopCard(
  state: PlayState,
  instanceId: string,
  update: (card: PlayCard) => PlayCard,
): PlayState {
  const next = cloneState(state);
  const location = locateCard(next, instanceId);
  if (!location || location.parentId) return state;
  next.zones[location.zone][location.index] = update(next.zones[location.zone][location.index]);
  return next;
}

export function addDamage(state: PlayState, instanceId: string, amount: number): PlayState {
  return updateTopCard(state, instanceId, (card) => ({
    ...card,
    damage: Math.max(0, card.damage + amount),
  }));
}

export function setDamage(state: PlayState, instanceId: string, amount: number): PlayState {
  return updateTopCard(state, instanceId, (card) => ({
    ...card,
    damage: Math.max(0, amount),
  }));
}

export function toggleMarker(state: PlayState, instanceId: string): PlayState {
  return updateTopCard(state, instanceId, (card) => ({
    ...card,
    marker: !card.marker,
  }));
}

export function flipCard(state: PlayState, instanceId: string): PlayState {
  return updateTopCard(state, instanceId, (card) => ({
    ...card,
    faceDown: !card.faceDown,
  }));
}

export function discardAll(state: PlayState, instanceId: string): PlayState {
  return moveCard(state, instanceId, "discard");
}

export function returnPokemonDiscardRest(state: PlayState, instanceId: string): PlayState {
  const next = cloneState(state);
  const location = locateCard(next, instanceId);
  if (!location || location.parentId) return state;
  const card = next.zones[location.zone][location.index];
  next.zones.discard.push(...card.attached.map(resetBoardFields), ...card.evolution.map(resetBoardFields));
  card.attached = [];
  card.evolution = [];
  return moveCard(next, instanceId, "hand");
}

export function discardAllEnergy(state: PlayState, instanceId: string): PlayState {
  const next = cloneState(state);
  const location = locateCard(next, instanceId);
  if (!location || location.parentId) return state;
  const card = next.zones[location.zone][location.index];
  const energy = card.attached.filter((row) => isEnergy(row.card));
  card.attached = card.attached.filter((row) => !isEnergy(row.card));
  next.zones.discard.push(...energy.map(resetBoardFields));
  return next;
}

export function nextTurn(state: PlayState): PlayState {
  return { ...state, turn: state.turn + 1 };
}

export function flipCoin(state: PlayState, rng: Rng = Math.random): PlayState {
  return { ...state, coin: rng() < 0.5 ? "heads" : "tails" };
}

export function toggleVstar(state: PlayState): PlayState {
  return { ...state, vstarUsed: !state.vstarUsed };
}

export function toggleGx(state: PlayState): PlayState {
  return { ...state, gxUsed: !state.gxUsed };
}

export function peekDeck(state: PlayState, count: number, edge: "top" | "bottom") {
  if (edge === "top") return state.zones.deck.slice(0, count);
  return state.zones.deck.slice(Math.max(0, state.zones.deck.length - count));
}

export function sortCards(cards: PlayCard[]) {
  const order = (card: PlayCard) =>
    isPokemon(card.card) ? 0 : /trainer/i.test(card.card.supertype) ? 1 : 2;
  return [...cards].sort((a, b) => {
    const byType = order(a) - order(b);
    if (byType !== 0) return byType;
    return a.card.name.localeCompare(b.card.name);
  });
}

export function inPlayTargets(state: PlayState) {
  return [...state.zones.active, ...state.zones.bench];
}
