import type { CardWithSet } from "@/lib/types/database";

export const ZONE_IDS = [
  "deck",
  "hand",
  "prizes",
  "active",
  "bench",
  "stadium",
  "discard",
  "lostZone",
  "table",
] as const;

export type ZoneId = (typeof ZONE_IDS)[number];

export type PlayCard = {
  instanceId: string;
  card: CardWithSet;
  faceDown: boolean;
  damage: number;
  marker: boolean;
  attached: PlayCard[];
  evolution: PlayCard[];
  /** Bench position 0–4. Unset when the card is not on the Bench. */
  benchSlot?: number;
};

export type PlayState = {
  zones: Record<ZoneId, PlayCard[]>;
  turn: number;
  vstarUsed: boolean;
  gxUsed: boolean;
  coin: "heads" | "tails" | null;
  mulligans: number;
  awaitingMulligan: boolean;
  openingKept: boolean;
};

export type Rng = () => number;

export type CardLocation = {
  zone: ZoneId;
  index: number;
  parentId?: string;
  slot?: "attached" | "evolution";
};
