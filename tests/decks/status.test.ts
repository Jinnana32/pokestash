import assert from "node:assert/strict";
import { test } from "node:test";

import {
  calculateDeckStats,
  completedDecks,
  countByFormat,
  countByStatus,
  filterDecks,
  sortDecks,
  withDeckStats,
  type DeckForStats,
} from "../../src/lib/decks/status";

function deck(
  partial: Partial<DeckForStats> & {
    card_quantities: DeckForStats["card_quantities"];
  },
): DeckForStats {
  const card_count = partial.card_quantities.reduce((s, r) => s + r.quantity, 0);
  return {
    id: partial.id ?? "d1",
    name: partial.name ?? "Test",
    format: partial.format ?? "standard",
    updated_at: partial.updated_at ?? "2026-01-01T00:00:00Z",
    card_count: partial.card_count ?? card_count,
    card_quantities: partial.card_quantities,
  };
}

test("draft when list is under 60, even if all listed cards are owned", () => {
  const stats = calculateDeckStats(
    deck({
      card_quantities: [
        { card_id: "a", quantity: 4 },
        { card_id: "b", quantity: 2 },
      ],
    }),
    new Map([
      ["a", 4],
      ["b", 2],
    ]),
  );
  assert.equal(stats.status, "draft");
  assert.equal(stats.requiredCardCount, 6);
  assert.equal(stats.ownedCardCount, 6);
  assert.equal(stats.missingCardCount, 0);
  assert.equal(stats.deckListComplete, false);
  assert.equal(stats.collectionComplete, true);
});

test("draft with partial ownership uses list size as denominator", () => {
  const stats = calculateDeckStats(
    deck({
      card_quantities: [
        { card_id: "a", quantity: 4 },
        { card_id: "b", quantity: 2 },
      ],
    }),
    new Map([["a", 4]]),
  );
  assert.equal(stats.status, "draft");
  assert.equal(stats.ownedCardCount, 4);
  assert.equal(stats.missingCardCount, 2);
});

test("missing_cards when list is 60 but collection is short", () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    card_id: `c${i}`,
    quantity: 4,
  }));
  const owned = new Map(rows.map((r) => [r.card_id, 2]));
  const stats = calculateDeckStats(deck({ card_quantities: rows }), owned);
  assert.equal(stats.requiredCardCount, 60);
  assert.equal(stats.ownedCardCount, 30);
  assert.equal(stats.missingCardCount, 30);
  assert.equal(stats.status, "missing_cards");
});

test("ready only when list is 60 and every required copy is owned", () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    card_id: `c${i}`,
    quantity: 4,
  }));
  const owned = new Map(rows.map((r) => [r.card_id, 4]));
  const stats = calculateDeckStats(deck({ card_quantities: rows }), owned);
  assert.equal(stats.status, "ready");
  assert.equal(stats.ownedCardCount, 60);
  assert.equal(stats.missingCardCount, 0);
});

test("extra owned copies do not inflate the owned count", () => {
  const stats = calculateDeckStats(
    deck({ card_quantities: [{ card_id: "a", quantity: 4 }] }),
    new Map([["a", 9]]),
  );
  assert.equal(stats.ownedCardCount, 4);
  assert.equal(stats.missingCardCount, 0);
});

test("59 owned of 60 is never ready", () => {
  const rows = [
    ...Array.from({ length: 14 }, (_, i) => ({ card_id: `c${i}`, quantity: 4 })),
    { card_id: "last", quantity: 4 },
  ];
  const owned = new Map([
    ...rows.slice(0, -1).map((r) => [r.card_id, 4] as const),
    ["last", 3],
  ]);
  const stats = calculateDeckStats(deck({ card_quantities: rows }), owned);
  assert.equal(stats.requiredCardCount, 60);
  assert.equal(stats.ownedCardCount, 59);
  assert.equal(stats.status, "missing_cards");
});

test("filter and counts combine format with status", () => {
  const decks = withDeckStats(
    [
      deck({
        id: "1",
        name: "Ready Std",
        format: "standard",
        card_quantities: Array.from({ length: 15 }, (_, i) => ({
          card_id: `r${i}`,
          quantity: 4,
        })),
      }),
      deck({
        id: "2",
        name: "Draft Std",
        format: "standard",
        card_quantities: [{ card_id: "d", quantity: 6 }],
      }),
      deck({
        id: "3",
        name: "Missing Exp",
        format: "expanded",
        updated_at: "2026-02-01T00:00:00Z",
        card_quantities: Array.from({ length: 15 }, (_, i) => ({
          card_id: `m${i}`,
          quantity: 4,
        })),
      }),
    ],
    new Map([
      ...Array.from({ length: 15 }, (_, i) => [`r${i}`, 4] as const),
      ["d", 6],
      ...Array.from({ length: 15 }, (_, i) => [`m${i}`, 1] as const),
    ]),
  );

  assert.equal(countByStatus(decks).ready, 1);
  assert.equal(countByStatus(decks).draft, 1);
  assert.equal(countByStatus(decks).missing_cards, 1);
  assert.equal(countByFormat(decks).standard, 2);
  assert.equal(countByFormat(decks).expanded, 1);

  const filtered = filterDecks(decks, { format: "standard", status: "draft" });
  assert.deepEqual(
    filtered.map((d) => d.id),
    ["2"],
  );
});

test("completedDecks keeps only full lists with every copy owned", () => {
  const readyRows = (prefix: string) =>
    Array.from({ length: 15 }, (_, i) => ({
      card_id: `${prefix}${i}`,
      quantity: 4,
    }));
  const decks = [
    deck({ id: "ready-b", name: "Zard", card_quantities: readyRows("z") }),
    deck({
      id: "draft",
      name: "Draft",
      card_quantities: [{ card_id: "d", quantity: 6 }],
    }),
    deck({ id: "missing", name: "Missing", card_quantities: readyRows("m") }),
    deck({ id: "ready-a", name: "Bolt", card_quantities: readyRows("b") }),
  ];
  const owned = new Map<string, number>([
    ...readyRows("z").map((row) => [row.card_id, 4] as const),
    ...readyRows("b").map((row) => [row.card_id, 4] as const),
    ...readyRows("m").map((row) => [row.card_id, 2] as const),
    ["d", 6],
  ]);

  assert.deepEqual(
    completedDecks(decks, owned).map((item) => item.id),
    ["ready-a", "ready-b"],
  );
  assert.deepEqual(completedDecks(decks, undefined), []);
});

test("sort by name and completion", () => {
  const decks = withDeckStats(
    [
      deck({
        id: "a",
        name: "Bravo",
        updated_at: "2026-01-01T00:00:00Z",
        card_quantities: [{ card_id: "x", quantity: 2 }],
      }),
      deck({
        id: "b",
        name: "Alpha",
        updated_at: "2026-01-02T00:00:00Z",
        card_quantities: [{ card_id: "y", quantity: 4 }],
      }),
    ],
    new Map([
      ["x", 2],
      ["y", 1],
    ]),
  );

  assert.deepEqual(
    sortDecks(decks, "name_asc").map((d) => d.name),
    ["Alpha", "Bravo"],
  );
  assert.deepEqual(
    sortDecks(decks, "most_complete").map((d) => d.id),
    ["a", "b"],
  );
  assert.deepEqual(
    sortDecks(decks, "least_complete").map((d) => d.id),
    ["b", "a"],
  );
});
