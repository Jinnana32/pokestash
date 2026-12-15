import assert from "node:assert/strict";
import { test } from "node:test";

import type { ImportCardPreview } from "../../src/lib/decks/import-types";
import {
  mergeDuplicates,
  reconstructDeck,
  type ReviewItem,
} from "../../src/features/deck-image-import/services/deckReconstructor";

function card(id: string, name: string): ImportCardPreview {
  return { id, name, setId: "sv1", setName: null, setCode: "SVI", number: "1", supertype: "Trainer", imageSmall: null };
}

function item(key: string, c: ImportCardPreview | null, quantity: number | null): ReviewItem {
  return { key, cellIndex: null, card: c, quantity, status: "matched", reviewed: true };
}

test("rows without a card or quantity block creation instead of being dropped", () => {
  const deck = reconstructDeck(
    [item("a", card("x", "Ultra Ball"), 4), item("b", null, 2), item("c", card("y", "Nest Ball"), null)],
    "Test",
    "standard",
  );
  assert.equal(deck.ready, false);
  assert.deepEqual(
    deck.issues.find((i) => i.kind === "missing_card"),
    { kind: "missing_card", keys: ["b"] },
  );
  assert.deepEqual(
    deck.issues.find((i) => i.kind === "missing_quantity"),
    { kind: "missing_quantity", keys: ["c"] },
  );
  assert.deepEqual(deck.cards, [{ cardId: "x", name: "Ultra Ball", quantity: 4 }]);
});

test("does not force the total to 60", () => {
  const deck = reconstructDeck([item("a", card("x", "Ultra Ball"), 4)], "Test", "standard");
  assert.equal(deck.ready, true);
  assert.equal(deck.totalCards, 4);
  assert.deepEqual(
    deck.issues.find((i) => i.kind === "total"),
    { kind: "total", total: 4 },
  );
});

test("flags more than four copies by name across printings, except basic energy", () => {
  const deck = reconstructDeck(
    [
      item("a", card("x1", "Ultra Ball"), 3),
      item("b", card("x2", "Ultra Ball"), 2),
      item("c", card("e", "Basic Psychic Energy"), 9),
    ],
    "Test",
    "standard",
  );
  const over = deck.issues.filter((i) => i.kind === "too_many_copies");
  assert.equal(over.length, 1);
  assert.equal(over[0].kind === "too_many_copies" && over[0].total, 5);
});

test("detects and merges duplicate rows of the same card", () => {
  const items = [item("a", card("x", "Ultra Ball"), 2), item("b", card("x", "Ultra Ball"), 1), item("c", card("y", "Nest Ball"), 1)];
  const deck = reconstructDeck(items, "Test", "standard");
  assert.ok(deck.issues.some((i) => i.kind === "duplicate" && i.cardId === "x"));
  assert.deepEqual(deck.cards.find((c) => c.cardId === "x")?.quantity, 3);

  const merged = mergeDuplicates(items, "x");
  assert.equal(merged.length, 2);
  assert.equal(merged.find((i) => i.key === "a")?.quantity, 3);
});
