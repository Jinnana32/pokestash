"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Plus, Trash2 } from "lucide-react";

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
import type { DeckFormat } from "@/lib/types/database";

export function DecksList() {
  const router = useRouter();
  const { data: decks, isLoading } = useDecks();
  const createDeck = useCreateDeck();
  const removeDeck = useDeleteDeck();
  const duplicate = useDuplicateDeck();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("standard");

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
      </Card>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading decks…
        </div>
      ) : decks && decks.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((deck) => (
            <div
              key={deck.id}
              className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4"
            >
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
                  onClick={() => duplicate.mutate(deck.id)}
                >
                  <Copy className="size-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  onClick={() => removeDeck.mutate(deck.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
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
