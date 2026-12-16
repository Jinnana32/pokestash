import { isEnergy, isPokemon, isTool } from "@/lib/playtest/engine";
import type { PlayCard } from "@/lib/playtest/types";

export const ATTACHMENT_COLORS = {
  evolution: "#FF2B87",
  tool: "#00DDF5",
  energy: "#FFB21A",
} as const;

export function splitPlayAttachments(card: PlayCard) {
  const tools: PlayCard[] = [];
  const energy: PlayCard[] = [];
  const pokemon: PlayCard[] = [];
  const other: PlayCard[] = [];
  for (const attached of card.attached) {
    if (isEnergy(attached.card)) energy.push(attached);
    else if (isTool(attached.card)) tools.push(attached);
    else if (isPokemon(attached.card)) pokemon.push(attached);
    else other.push(attached);
  }
  return {
    evolution: card.evolution,
    tools,
    energy,
    pokemon,
    other,
    previous: card.evolution.at(-1) ?? null,
  };
}

export function hasPlayAttachments(card: PlayCard) {
  return card.attached.length > 0 || card.evolution.length > 0;
}
