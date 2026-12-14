"use client";

import { useMemo, useState } from "react";
import { Loader2, Plus, Search } from "lucide-react";

import { CardTile } from "@/components/cards/card-tile";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAddToCollection } from "@/hooks/use-collection";
import { useCardSearch } from "@/hooks/use-card-search";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useSets } from "@/hooks/use-sets";
import type { CollectionLocation } from "@/lib/types/database";

export function AddCardDialog() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 350);
  const [setId, setSetId] = useState<string>("all");
  const [location, setLocation] = useState<CollectionLocation>("binder");
  const [quantity, setQuantity] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: sets } = useSets();
  const { data: cards, isFetching } = useCardSearch({
    q: debouncedQ,
    setId: setId === "all" ? undefined : setId,
    limit: 36,
  });
  const add = useAddToCollection();

  const selected = useMemo(
    () => cards?.find((c) => c.id === selectedId) ?? null,
    [cards, selectedId],
  );

  async function handleAdd() {
    if (!selected) return;
    await add.mutateAsync({
      cardId: selected.id,
      quantity,
      location,
    });
    setSelectedId(null);
    setQuantity(1);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <Plus className="size-4" />
            Add cards
          </Button>
        }
      />
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col gap-4 overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Add from catalog</DialogTitle>
          <DialogDescription>
            Search by name, number, or set. Tag each add as binder, stash, or
            bulk.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-[1fr_180px_120px]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search cards…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select
            value={setId}
            onValueChange={(v) => setSetId(v ?? "all")}
          >
            <SelectTrigger>
              <SelectValue placeholder="Set" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sets</SelectItem>
              {(sets ?? []).map((set) => (
                <SelectItem key={set.id} value={set.id}>
                  {set.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={location}
            onValueChange={(v) =>
              setLocation((v ?? "binder") as CollectionLocation)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="binder">Binder</SelectItem>
              <SelectItem value="stash">Stash</SelectItem>
              <SelectItem value="bulk">Bulk</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-md border bg-muted/20 p-3">
          {isFetching ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Searching…
            </div>
          ) : cards && cards.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {cards.map((card) => (
                <CardTile
                  key={card.id}
                  card={card}
                  selected={selectedId === card.id}
                  onClick={() => setSelectedId(card.id)}
                />
              ))}
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {debouncedQ.trim().length >= 2
                ? "No cards matched. Try another name, set filter, or card id (e.g. sv03-125)."
                : "Type at least 2 characters to search TCGdex (e.g. Charizard, Nest Ball)."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-3">
          <div className="space-y-1 text-sm">
            <div className="font-medium">
              {selected ? selected.name : "Select a card"}
            </div>
            {selected ? (
              <div className="text-muted-foreground">
                {selected.sets?.name} · #{selected.number}
                {selected.rarity ? ` · ${selected.rarity}` : ""}
              </div>
            ) : null}
          </div>
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="qty">Qty</Label>
              <Input
                id="qty"
                type="number"
                min={1}
                className="w-20"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, Number(e.target.value) || 1))
                }
              />
            </div>
            <Button
              disabled={!selected || add.isPending}
              onClick={handleAdd}
            >
              {add.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Add
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
