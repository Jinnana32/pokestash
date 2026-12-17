import { test } from "node:test";
import assert from "node:assert/strict";

import {
  sortCollectionItems,
  sortNeedsFullLoad,
  type CollectionSortKey,
} from "../../src/lib/collection/sort";
import type { CollectionItemWithCard } from "../../src/lib/types/database";

function item(
  id: string,
  patch: {
    quantity?: number;
    updated_at?: string;
    cards?: Partial<CollectionItemWithCard["cards"]>;
  } = {},
): CollectionItemWithCard {
  return {
    id,
    user_id: "u",
    card_id: id,
    quantity: patch.quantity ?? 1,
    location: "binder",
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: patch.updated_at ?? "2026-01-01T00:00:00Z",
    cards: {
      id,
      set_id: "sv01",
      name: id,
      number: "1",
      rarity: "Common",
      supertype: "Pokémon",
      subtypes: null,
      types: ["Grass"],
      regulation_mark: "H",
      legalities: null,
      artist: null,
      image_small: null,
      image_large: null,
      hp: "70",
      evolves_from: null,
      updated_at: "2026-01-01T00:00:00Z",
      sets: {
        id: "sv01",
        name: "Scarlet & Violet",
        series: "Scarlet & Violet",
        symbol_url: null,
        ptcgo_code: "SVI",
        release_date: "2023-03-31",
      },
      ...(patch.cards ?? {}),
    } as CollectionItemWithCard["cards"],
  };
}

test("type order is Pokémon, Item, Supporter, Stadium, Energy", () => {
  const rows = [
    item("e", { cards: { name: "Energy", supertype: "Energy", subtypes: ["Basic"] } }),
    item("s", { cards: { name: "Boss", supertype: "Trainer", subtypes: ["Supporter"] } }),
    item("p", { cards: { name: "Pikachu", supertype: "Pokémon" } }),
    item("i", { cards: { name: "Nest Ball", supertype: "Trainer", subtypes: ["Item"] } }),
    item("st", { cards: { name: "Stadium", supertype: "Trainer", subtypes: ["Stadium"] } }),
  ];
  const sorted = sortCollectionItems(rows, ["type"]);
  assert.deepEqual(
    sorted.map((r) => r.id),
    ["p", "i", "s", "st", "e"],
  );
});

test("combined type then block keeps type groups and orders H, I, K", () => {
  const rows = [
    item("pk", { cards: { name: "K", supertype: "Pokémon", regulation_mark: "K" } }),
    item("ih", { cards: { name: "Item H", supertype: "Trainer", subtypes: ["Item"], regulation_mark: "H" } }),
    item("ph", { cards: { name: "H", supertype: "Pokémon", regulation_mark: "H" } }),
    item("pi", { cards: { name: "I", supertype: "Pokémon", regulation_mark: "I" } }),
  ];
  const sorted = sortCollectionItems(rows, ["type", "block"]);
  assert.deepEqual(
    sorted.map((r) => r.id),
    ["ph", "pi", "pk", "ih"],
  );
});

test("expansion prefers newer release dates", () => {
  const rows = [
    item("old", {
      cards: {
        name: "Old",
        sets: {
          id: "sv01",
          name: "Scarlet & Violet",
          series: "Scarlet & Violet",
          symbol_url: null,
          ptcgo_code: "SVI",
          release_date: "2023-03-31",
        },
      },
    }),
    item("new", {
      cards: {
        name: "New",
        sets: {
          id: "me01",
          name: "Mega",
          series: "Mega Evolution",
          symbol_url: null,
          ptcgo_code: "MEG",
          release_date: "2025-09-26",
        },
      },
    }),
  ];
  const sorted = sortCollectionItems(rows, ["expansion"]);
  assert.equal(sorted[0]!.id, "new");
});

test("sortNeedsFullLoad is false only for recently added", () => {
  assert.equal(sortNeedsFullLoad(["updated"]), false);
  assert.equal(sortNeedsFullLoad(["type"]), true);
  assert.equal(sortNeedsFullLoad(["updated", "type"] as CollectionSortKey[]), true);
});
