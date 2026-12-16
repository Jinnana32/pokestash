import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addDamage,
  attachCard,
  discardAllEnergy,
  tryAttachCard,
  draw,
  benchCardAt,
  evolveOnto,
  expandDeck,
  handHasBasic,
  isBasicPokemon,
  moveCard,
  mulligan,
  placeStadium,
  resetGame,
  returnPokemonDiscardRest,
  setDamage,
  shuffle,
  startGame,
  shuffleHandIntoDeckAndDraw,
  putHandOnBottomAndDraw,
  toggleMarker,
  tryMoveCard,
} from "../../src/lib/playtest/engine";
import { splitPlayAttachments } from "../../src/lib/playtest/attachments";
import type { CardWithSet, DeckCardWithCard } from "../../src/lib/types/database";

function card(partial: Partial<CardWithSet> & Pick<CardWithSet, "id" | "name" | "supertype">): CardWithSet {
  return {
    set_id: "sv06",
    number: "1",
    rarity: null,
    subtypes: null,
    types: null,
    regulation_mark: null,
    legalities: null,
    artist: null,
    image_small: null,
    image_large: null,
    hp: null,
    evolves_from: null,
    updated_at: "2026-01-01T00:00:00Z",
    sets: null,
    ...partial,
  };
}

function row(cardRow: CardWithSet, quantity: number): DeckCardWithCard {
  return {
    id: `${cardRow.id}-row`,
    deck_id: "deck-1",
    card_id: cardRow.id,
    quantity,
    cards: cardRow,
  };
}

function sampleDeck(): DeckCardWithCard[] {
  return [
    row(
      card({
        id: "dreepy",
        name: "Dreepy",
        supertype: "Pokémon",
        subtypes: ["Basic"],
        hp: "70",
      }),
      4,
    ),
    row(
      card({
        id: "drakloak",
        name: "Drakloak",
        supertype: "Pokémon",
        subtypes: ["Stage1"],
        evolves_from: "Dreepy",
        hp: "90",
      }),
      4,
    ),
    row(
      card({
        id: "energy",
        name: "Basic Fire Energy",
        supertype: "Energy",
        subtypes: ["Basic"],
      }),
      12,
    ),
    row(
      card({
        id: "ultra",
        name: "Ultra Ball",
        supertype: "Trainer",
        subtypes: ["Item"],
      }),
      40,
    ),
  ];
}

function sequence(values: number[]) {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

test("expandDeck creates one instance per copy", () => {
  const cards = expandDeck(sampleDeck());
  assert.equal(cards.length, 60);
  assert.equal(new Set(cards.map((item) => item.instanceId)).size, 60);
});

test("shuffle keeps every card", () => {
  const cards = expandDeck(sampleDeck());
  const shuffled = shuffle(cards, sequence([0.1, 0.8, 0.3, 0.6]));
  assert.equal(shuffled.length, 60);
  assert.deepEqual(
    [...shuffled.map((item) => item.instanceId)].sort(),
    [...cards.map((item) => item.instanceId)].sort(),
  );
});

test("new game deals 7 hand, 6 prizes, and 47 deck", () => {
  const state = startGame(sampleDeck(), sequence([0.2, 0.4, 0.6, 0.8]));
  assert.equal(state.zones.hand.length, 7);
  assert.equal(state.zones.prizes.length, 6);
  assert.equal(state.zones.deck.length, 47);
  assert.equal(state.zones.prizes.every((item) => item.faceDown), true);
  assert.equal(state.turn, 0);
});

test("draw moves cards from the top of the deck into hand", () => {
  const started = startGame(sampleDeck(), () => 0.3);
  const top = started.zones.deck[0]?.instanceId;
  const next = draw(started, 2);
  assert.equal(next.zones.hand.length, 9);
  assert.equal(next.zones.deck.length, 45);
  assert.equal(next.zones.hand[7]?.instanceId, top);
});

test("moveCard can search a card from deck to hand", () => {
  const started = startGame(sampleDeck(), () => 0.5);
  const target = started.zones.deck[3];
  assert.ok(target);
  const next = moveCard(started, target.instanceId, "hand");
  assert.equal(next.zones.deck.length, 46);
  assert.equal(next.zones.hand.some((item) => item.instanceId === target.instanceId), true);
});

test("attach and evolve keep stacks on the in-play Pokemon", () => {
  let state = startGame(sampleDeck(), () => 0);
  const basic = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find((item) =>
    isBasicPokemon(item.card),
  );
  const energy = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (item) => item.card.id === "energy",
  );
  const stage1 = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (item) => item.card.id === "drakloak",
  );
  assert.ok(basic && energy && stage1);
  state = moveCard(state, basic.instanceId, "active");
  state = attachCard(state, energy.instanceId, basic.instanceId);
  state = attachCard(state, stage1.instanceId, basic.instanceId);
  const active = state.zones.active[0];
  assert.equal(active?.instanceId, stage1.instanceId);
  assert.equal(active?.attached[0]?.instanceId, energy.instanceId);
  assert.equal(active?.evolution[0]?.instanceId, basic.instanceId);
});

test("damage, marker, energy discard, and return Pokemon work", () => {
  let state = startGame(sampleDeck(), () => 0.1);
  const basic = [...state.zones.hand, ...state.zones.deck].find((item) => isBasicPokemon(item.card));
  const energy = [...state.zones.hand, ...state.zones.deck].find((item) => item.card.id === "energy");
  assert.ok(basic && energy);
  state = moveCard(state, basic.instanceId, "bench");
  state = attachCard(state, energy.instanceId, basic.instanceId);
  state = addDamage(state, basic.instanceId, 30);
  state = setDamage(state, basic.instanceId, 20);
  state = toggleMarker(state, basic.instanceId);
  assert.equal(state.zones.bench[0]?.damage, 20);
  assert.equal(state.zones.bench[0]?.marker, true);
  state = discardAllEnergy(state, basic.instanceId);
  assert.equal(state.zones.bench[0]?.attached.length, 0);
  assert.equal(state.zones.discard.some((item) => item.instanceId === energy.instanceId), true);
  state = attachCard(
    state,
    [...state.zones.hand, ...state.zones.deck, ...state.zones.discard].find(
      (item) => item.card.id === "energy" && item.instanceId !== energy.instanceId,
    )!.instanceId,
    basic.instanceId,
  );
  state = returnPokemonDiscardRest(state, basic.instanceId);
  assert.equal(state.zones.hand.some((item) => item.instanceId === basic.instanceId), true);
  assert.equal(state.zones.bench.length, 0);
});

test("stadium replace discards the previous Stadium and bench stops at 5", () => {
  const stadiumDeck = [
    row(
      card({
        id: "dreepy",
        name: "Dreepy",
        supertype: "Pokémon",
        subtypes: ["Basic"],
      }),
      8,
    ),
    row(
      card({
        id: "stadium",
        name: "Artazon",
        supertype: "Trainer",
        subtypes: ["Stadium"],
      }),
      2,
    ),
    row(
      card({
        id: "ultra",
        name: "Ultra Ball",
        supertype: "Trainer",
        subtypes: ["Item"],
      }),
      50,
    ),
  ];
  let state = startGame(stadiumDeck, () => 0);
  const basics = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].filter((item) =>
    isBasicPokemon(item.card),
  );
  const stadiums = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].filter(
    (item) => item.card.id === "stadium",
  );
  assert.ok(basics.length >= 6 && stadiums.length === 2);
  state = tryMoveCard(state, basics[0]!.instanceId, "active").state;
  for (let i = 1; i <= 5; i += 1) {
    const attempt = tryMoveCard(state, basics[i]!.instanceId, "bench");
    assert.equal(attempt.error, undefined);
    state = attempt.state;
  }
  const overflow = tryMoveCard(state, basics[6]!.instanceId, "bench");
  assert.equal(overflow.error, "The Bench already has 5 Pokémon.");
  assert.equal(overflow.state.zones.bench.length, 5);

  state = placeStadium(state, stadiums[0]!.instanceId).state;
  state = placeStadium(state, stadiums[1]!.instanceId).state;
  assert.equal(state.zones.stadium[0]?.instanceId, stadiums[1]!.instanceId);
  assert.equal(state.zones.discard.some((item) => item.instanceId === stadiums[0]!.instanceId), true);
});

test("opening keeps a no-Basic hand so the player can mulligan", () => {
  const mixed = [
    row(
      card({
        id: "ultra",
        name: "Ultra Ball",
        supertype: "Trainer",
      }),
      53,
    ),
    row(
      card({
        id: "dreepy",
        name: "Dreepy",
        supertype: "Pokémon",
        subtypes: ["Basic"],
      }),
      7,
    ),
  ];
  const opened = startGame(mixed, sequence([0.11, 0.37, 0.58, 0.82, 0.19, 0.64]));
  assert.equal(opened.mulligans, 0);
  assert.equal(opened.awaitingMulligan, !handHasBasic(opened));
  assert.equal(opened.zones.hand.length, 7);
  assert.equal(opened.zones.prizes.length, 6);
  assert.equal(opened.zones.deck.length, 47);

  const bricks = [
    row(
      card({
        id: "ultra",
        name: "Ultra Ball",
        supertype: "Trainer",
      }),
      60,
    ),
  ];
  const state = startGame(bricks, () => 0.2);
  assert.equal(handHasBasic(state), false);
  assert.equal(state.awaitingMulligan, true);
  assert.equal(state.mulligans, 0);
  assert.equal(state.zones.hand.length, 7);
  const redrawn = mulligan(state, () => 0.2);
  assert.equal(redrawn.mulligans, 1);
  assert.equal(handHasBasic(redrawn), false);
  assert.equal(redrawn.awaitingMulligan, true);
  assert.equal(redrawn.zones.hand.length, 7);
  const reset = resetGame(redrawn, () => 0.4);
  assert.equal(reset.mulligans, 0);
  assert.equal(reset.zones.deck.length, 47);
});

test("splitPlayAttachments keeps evolution, tools, and energy identities", () => {
  const dreepy = card({
    id: "dreepy",
    name: "Dreepy",
    supertype: "Pokémon",
    subtypes: ["Basic"],
  });
  const drakloak = card({
    id: "drakloak",
    name: "Drakloak",
    supertype: "Pokémon",
    subtypes: ["Stage1"],
    evolves_from: "Dreepy",
  });
  const charm = card({
    id: "charm",
    name: "Bravery Charm",
    supertype: "Trainer",
    subtypes: ["Tool"],
  });
  const fire = card({
    id: "fire",
    name: "Fire Energy",
    supertype: "Energy",
    types: ["Fire"],
  });
  const stacked = {
    instanceId: "drakloak#1",
    card: drakloak,
    faceDown: false,
    damage: 0,
    marker: false,
    attached: [
      {
        instanceId: "charm#1",
        card: charm,
        faceDown: false,
        damage: 0,
        marker: false,
        attached: [],
        evolution: [],
      },
      {
        instanceId: "fire#1",
        card: fire,
        faceDown: false,
        damage: 0,
        marker: false,
        attached: [],
        evolution: [],
      },
    ],
    evolution: [
      {
        instanceId: "dreepy#1",
        card: dreepy,
        faceDown: false,
        damage: 0,
        marker: false,
        attached: [],
        evolution: [],
      },
    ],
  };
  const split = splitPlayAttachments(stacked);
  assert.equal(split.previous?.instanceId, "dreepy#1");
  assert.equal(split.tools[0]?.instanceId, "charm#1");
  assert.equal(split.energy[0]?.instanceId, "fire#1");
  assert.equal(split.energy[0]?.card.id, "fire");
  assert.equal(split.pokemon.length, 0);
});

test("attaching a Pokemon evolves it onto the target stack", () => {
  let state = startGame(sampleDeck(), () => 0.1);
  const basic = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (item) => item.card.id === "dreepy",
  );
  const stage1 = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (item) => item.card.id === "drakloak",
  );
  assert.ok(basic && stage1);
  state = moveCard(state, basic.instanceId, "active");
  state = attachCard(state, stage1.instanceId, basic.instanceId);
  const active = state.zones.active[0];
  assert.equal(active?.instanceId, stage1.instanceId);
  assert.equal(active?.card.name, "Drakloak");
  assert.equal(active?.evolution[0]?.instanceId, basic.instanceId);
  assert.equal(active?.attached.length, 0);
});

test("bench Pokemon stay in the slot they were placed on", () => {
  let state = startGame(sampleDeck(), () => 0.1);
  const basics = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].filter((item) =>
    isBasicPokemon(item.card),
  );
  assert.ok(basics.length >= 2);
  const first = tryMoveCard(state, basics[0]!.instanceId, "bench", 3);
  assert.equal(first.error, undefined);
  state = first.state;
  assert.equal(benchCardAt(state, 3)?.instanceId, basics[0]!.instanceId);
  assert.equal(benchCardAt(state, 0), null);
  const second = tryMoveCard(state, basics[1]!.instanceId, "bench", 1);
  assert.equal(second.error, undefined);
  state = second.state;
  assert.equal(benchCardAt(state, 1)?.instanceId, basics[1]!.instanceId);
  assert.equal(benchCardAt(state, 3)?.instanceId, basics[0]!.instanceId);
  const relocated = tryMoveCard(state, basics[0]!.instanceId, "bench", 4);
  assert.equal(relocated.error, undefined);
  state = relocated.state;
  assert.equal(benchCardAt(state, 4)?.instanceId, basics[0]!.instanceId);
  assert.equal(benchCardAt(state, 3), null);
});

test("energy can attach to an evolved Pokemon on the bench", () => {
  let state = startGame(sampleDeck(), () => 0.1);
  const basic = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find((item) =>
    isBasicPokemon(item.card),
  );
  const stage1 = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (item) => item.card.id === "drakloak",
  );
  const energy = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (entry) => entry.card.id === "energy",
  );
  assert.ok(basic && stage1 && energy);
  state = moveCard(state, basic.instanceId, "bench");
  state = evolveOnto(state, stage1.instanceId, basic.instanceId);
  const evolved = state.zones.bench[0]!;
  assert.equal(evolved.card.name, "Drakloak");
  const attached = tryAttachCard(state, energy.instanceId, evolved.instanceId);
  assert.equal(attached.error, undefined);
  assert.equal(attached.state.zones.bench[0]?.attached[0]?.instanceId, energy.instanceId);
});

test("supporters and items cannot attach to a Pokemon", () => {
  let state = startGame(sampleDeck(), () => 0.1);
  const basic = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find((item) =>
    isBasicPokemon(item.card),
  );
  const item = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (entry) => entry.card.id === "ultra",
  );
  const energy = [...state.zones.hand, ...state.zones.deck, ...state.zones.prizes].find(
    (entry) => entry.card.id === "energy",
  );
  assert.ok(basic && item && energy);
  state = moveCard(state, basic.instanceId, "active");
  const blocked = tryAttachCard(state, item.instanceId, basic.instanceId);
  assert.equal(blocked.error, "Only a Pokémon Tool can attach to a Pokémon.");
  assert.equal(blocked.state.zones.active[0]?.attached.length, 0);
  state = attachCard(state, energy.instanceId, basic.instanceId);
  assert.equal(state.zones.active[0]?.attached[0]?.instanceId, energy.instanceId);
});

test("play area rejects Pokemon, tools, and Energy, and accepts Item cards", () => {
  const deck = [
    row(
      card({
        id: "dreepy",
        name: "Dreepy",
        supertype: "Pokémon",
        subtypes: ["Basic"],
      }),
      20,
    ),
    row(
      card({
        id: "balloon",
        name: "Air Balloon",
        supertype: "Trainer",
        subtypes: ["Pokémon Tool", "Item"],
      }),
      8,
    ),
    row(
      card({
        id: "energy",
        name: "Basic Fire Energy",
        supertype: "Energy",
        subtypes: ["Basic"],
      }),
      8,
    ),
    row(
      card({
        id: "ultra",
        name: "Ultra Ball",
        supertype: "Trainer",
        subtypes: ["Item"],
      }),
      24,
    ),
  ];
  const state = startGame(deck, () => 0.2);
  const basic = [...state.zones.hand, ...state.zones.deck].find((item) => isBasicPokemon(item.card));
  const tool = [...state.zones.hand, ...state.zones.deck].find((item) => item.card.id === "balloon");
  const energy = [...state.zones.hand, ...state.zones.deck].find((item) => item.card.id === "energy");
  const item = [...state.zones.hand, ...state.zones.deck].find((item) => item.card.id === "ultra");
  assert.ok(basic && tool && energy && item);

  const pokemonAttempt = tryMoveCard(state, basic.instanceId, "table");
  assert.equal(pokemonAttempt.error, "Pokémon go in Active or on the Bench.");
  assert.equal(pokemonAttempt.state.zones.table.length, 0);

  const toolAttempt = tryMoveCard(state, tool.instanceId, "table");
  assert.equal(toolAttempt.error, "Attach a Pokémon Tool to a Pokémon.");
  assert.equal(toolAttempt.state.zones.table.length, 0);

  const energyAttempt = tryMoveCard(state, energy.instanceId, "table");
  assert.equal(energyAttempt.error, "Attach Energy to a Pokémon.");
  assert.equal(energyAttempt.state.zones.table.length, 0);

  const itemAttempt = tryMoveCard(state, item.instanceId, "table");
  assert.equal(itemAttempt.error, undefined);
  assert.equal(itemAttempt.state.zones.table[0]?.instanceId, item.instanceId);
});

test("shuffleHandIntoDeckAndDraw recycles the hand then draws", () => {
  const started = startGame(sampleDeck(), () => 0.4);
  const handIds = started.zones.hand.map((item) => item.instanceId);
  const next = shuffleHandIntoDeckAndDraw(started, 5, sequence([0.2, 0.8, 0.1, 0.6]));
  assert.equal(next.zones.hand.length, 5);
  assert.equal(next.zones.deck.length, 49);
  assert.equal(next.zones.prizes.length, 6);
  const pool = [...next.zones.hand, ...next.zones.deck].map((item) => item.instanceId);
  for (const id of handIds) assert.equal(pool.includes(id), true);
});

test("putHandOnBottomAndDraw parks the shuffled hand under the remaining deck", () => {
  const started = startGame(sampleDeck(), () => 0.3);
  const handIds = started.zones.hand.map((item) => item.instanceId);
  const next = putHandOnBottomAndDraw(started, 4, sequence([0.9, 0.1, 0.4]));
  assert.equal(next.zones.hand.length, 4);
  assert.equal(next.zones.deck.length, 50);
  const bottom = next.zones.deck.slice(-7).map((item) => item.instanceId);
  assert.deepEqual([...bottom].sort(), [...handIds].sort());
  assert.equal(next.zones.deck.slice(-7).every((item) => item.faceDown), true);
});

test("shuffleHandIntoDeckAndDraw with an empty hand still draws", () => {
  let state = startGame(sampleDeck(), () => 0.5);
  for (const card of [...state.zones.hand]) {
    state = moveCard(state, card.instanceId, "discard");
  }
  assert.equal(state.zones.hand.length, 0);
  const next = shuffleHandIntoDeckAndDraw(state, 3, () => 0.2);
  assert.equal(next.zones.hand.length, 3);
  assert.equal(next.zones.deck.length, 44);
});
