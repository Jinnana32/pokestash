import { PlaytestBoard } from "@/components/playtest/playtest-board";

export default async function DeckPlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="h-full min-h-0 bg-[#080D18]">
      <PlaytestBoard deckId={id} />
    </div>
  );
}
