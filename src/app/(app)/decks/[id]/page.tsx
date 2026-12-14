import { DeckBuilder } from "@/components/deck-builder/deck-builder";

export default async function DeckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeckBuilder deckId={id} />;
}
