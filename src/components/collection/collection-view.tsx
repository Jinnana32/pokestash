"use client";

import { useMemo, useState } from "react";
import { Loader2, Search, Trash2 } from "lucide-react";

import { AddCardDialog } from "@/components/collection/add-card-dialog";
import { CsvImportDialog } from "@/components/collection/csv-import-dialog";
import { CardTile } from "@/components/cards/card-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCollection,
  useDeleteCollectionItem,
  useUpsertCollectionItem,
} from "@/hooks/use-collection";
import { useSets } from "@/hooks/use-sets";
import type { CollectionLocation } from "@/lib/types/database";

export function CollectionView() {
  const [q, setQ] = useState("");
  const [location, setLocation] = useState<CollectionLocation | "all">("all");
  const [setId, setSetId] = useState("all");

  const { data: sets } = useSets();
  const { data: items, isLoading } = useCollection({
    q,
    location,
    setId: setId === "all" ? undefined : setId,
  });
  const upsert = useUpsertCollectionItem();
  const remove = useDeleteCollectionItem();

  const totals = useMemo(() => {
    const qty = (items ?? []).reduce((sum, item) => sum + item.quantity, 0);
    const unique = new Set((items ?? []).map((i) => i.card_id)).size;
    return { qty, unique };
  }, [items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Collection</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {totals.unique} unique · {totals.qty} total cards across binders,
            stashes, and bulks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CsvImportDialog />
          <AddCardDialog />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_160px_180px]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Filter owned cards…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          value={location}
          onValueChange={(v) =>
            setLocation((v ?? "all") as CollectionLocation | "all")
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Location" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All locations</SelectItem>
            <SelectItem value="binder">Binder</SelectItem>
            <SelectItem value="stash">Stash</SelectItem>
            <SelectItem value="bulk">Bulk</SelectItem>
          </SelectContent>
        </Select>
        <Select value={setId} onValueChange={(v) => setSetId(v ?? "all")}>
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
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading collection…
        </div>
      ) : items && items.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {items.map((item) => (
            <div key={item.id} className="space-y-2">
              <CardTile
                card={item.cards}
                ownedQty={item.quantity}
                footer={
                  <div className="flex items-center justify-between gap-1 pt-1">
                    <Badge variant="outline" className="capitalize">
                      {item.location}
                    </Badge>
                  </div>
                }
              />
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  className="h-8"
                  defaultValue={item.quantity}
                  onBlur={(e) => {
                    const next = Number(e.target.value);
                    if (Number.isNaN(next) || next === item.quantity) return;
                    upsert.mutate({
                      cardId: item.card_id,
                      quantity: next,
                      location: item.location,
                      notes: item.notes ?? undefined,
                    });
                  }}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8 shrink-0"
                  onClick={() => remove.mutate(item.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed bg-muted/20 px-6 py-16 text-center">
          <h2 className="text-lg font-medium">No cards yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Search TCGdex to add cards, or import a CSV using TCGdex card ids
            (e.g. sv03-125). Cards are saved into your collection as you add them.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <CsvImportDialog />
            <AddCardDialog />
          </div>
        </div>
      )}
    </div>
  );
}
