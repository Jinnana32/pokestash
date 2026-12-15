"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Link2, Loader2, Plus, Trash2, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateDeck,
  useDecks,
  useDeleteDeck,
  useDuplicateDeck,
} from "@/hooks/use-decks";
import { DeckCover } from "@/components/deck-builder/deck-cover";
import { ImportDeckDialog } from "@/components/deck-builder/import-deck-dialog";
import { TournamentListDialog } from "@/components/deck-builder/tournament-list-dialog";
import { usePasteImport, usePasteShortcutLabel } from "@/hooks/use-paste-import";
import type { DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function DecksList() {
  const router = useRouter();
  const { data: decks, isLoading } = useDecks();
  const createDeck = useCreateDeck();
  const removeDeck = useDeleteDeck();
  const duplicate = useDuplicateDeck();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("standard");
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [importRequest, setImportRequest] = useState({
    open: false,
    input: "",
    autoStart: false,
    nonce: 0,
  });
  const pasteShortcut = usePasteShortcutLabel();

  function openImport(input: string, autoStart: boolean) {
    setImportRequest((r) => ({ open: true, input, autoStart, nonce: r.nonce + 1 }));
  }

  usePasteImport((text) => openImport(text, true), !importRequest.open && !tournamentOpen);

  async function handleCreate() {
    const trimmed = name.trim() || "Untitled deck";
    const deck = await createDeck.mutateAsync({ name: trimmed, format });
    setName("");
    router.push(`/decks/${deck.id}`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Decks</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Build from your collection. Missing cards stay visible but greyed out
          in draft mode.
        </p>
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle className="text-base">New deck</CardTitle>
            <CardDescription>
              Start a Standard or Expanded list, then draft against your pool.
            </CardDescription>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Input
              placeholder="Deck name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:w-56"
            />
            <Select
              value={format}
              onValueChange={(v) =>
                setFormat((v ?? "standard") as DeckFormat)
              }
            >
              <SelectTrigger className="sm:w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="expanded">Expanded</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleCreate} disabled={createDeck.isPending}>
              {createDeck.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Create
            </Button>
          </div>
        </CardHeader>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-(--card-spacing) pt-4 text-sm text-muted-foreground">
          <Trophy className="size-4 text-amber-600" />
          <span>Want a proven list instead?</span>
          <Button size="sm" variant="outline" onClick={() => setTournamentOpen(true)}>
            Start from a tournament list
          </Button>
          <Button size="sm" variant="outline" onClick={() => openImport("", false)}>
            <Link2 className="size-3.5" />
            Import deck
          </Button>
          <span className="text-xs">
            or press{" "}
            <kbd className="rounded border bg-muted px-1 py-px font-sans text-[11px] text-foreground">
              {pasteShortcut ?? "⌘V / Ctrl+V"}
            </kbd>{" "}
            to paste a link
          </span>
        </div>
      </Card>

      <TournamentListDialog
        open={tournamentOpen}
        onOpenChange={setTournamentOpen}
        defaultFormat={format}
      />
      <ImportDeckDialog
        key={importRequest.nonce}
        open={importRequest.open}
        onOpenChange={(open) => setImportRequest((r) => ({ ...r, open }))}
        initialInput={importRequest.input}
        autoStart={importRequest.autoStart}
        defaultFormat={format}
      />

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading decks…
        </div>
      ) : decks && decks.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((deck) => (
            <div
              key={deck.id}
              className="group overflow-hidden rounded-xl border bg-card shadow-xs transition hover:border-primary/40 hover:shadow-md"
            >
              <Link
                href={`/decks/${deck.id}`}
                className="relative block aspect-[4/3] overflow-hidden bg-muted"
              >
                <DeckCover
                  src={deck.cover_image_url ?? deck.fallback_cover}
                  name={deck.name}
                  className="absolute inset-0 rounded-none shadow-none ring-0 transition duration-300 group-hover:scale-[1.02]"
                />
                <span
                  className={cn(
                    "absolute right-2 bottom-2 rounded-md bg-background/90 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shadow-sm",
                    deck.card_count === 60 ? "text-foreground" : "text-amber-700",
                  )}
                >
                  {deck.card_count}/60
                </span>
              </Link>
              <div className="flex items-start justify-between gap-3 p-3">
                <Link href={`/decks/${deck.id}`} className="min-w-0 flex-1">
                  <div className="truncate font-medium">{deck.name}</div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className="capitalize">
                      {deck.format}
                    </Badge>
                    <span>
                      Updated {new Date(deck.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                </Link>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label="Duplicate deck"
                    onClick={() => duplicate.mutate(deck.id)}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label="Delete deck"
                    onClick={() => removeDeck.mutate(deck.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          <h2 className="text-lg font-medium">No decks yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Create a deck to open the builder. Cards you do not own will appear
            greyed so you can see the shopping list.
          </p>
        </div>
      )}
    </div>
  );
}
