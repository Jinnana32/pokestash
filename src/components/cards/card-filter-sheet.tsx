"use client";

import { useMemo, useState } from "react";
import { Filter, RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CARD_TYPE_OPTIONS,
  COMPARE_OPS,
  EMPTY_CARD_FILTERS,
  LABEL_OPTIONS,
  MECHANIC_OPTIONS,
  RARITY_OPTIONS,
  SERIES_OPTIONS,
  STAGE_OPTIONS,
  TYPE_OPTIONS,
  countActiveFilters,
  toggleInList,
  type CardFilters,
  type CompareOp,
} from "@/lib/cards/filters";
import { cn } from "@/lib/utils";

function FilterChip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md border px-2 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground shadow-sm"
          : "border-border/80 bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-start">
      <Label className="pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </Label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ChipGroup({
  options,
  selected,
  onToggle,
}: {
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => (
        <FilterChip
          key={opt}
          active={selected.includes(opt)}
          onClick={() => onToggle(opt)}
        >
          {opt}
        </FilterChip>
      ))}
    </div>
  );
}

function CompareField({
  op,
  value,
  onOpChange,
  onValueChange,
  placeholder,
}: {
  op: CompareOp;
  value: string;
  onOpChange: (op: CompareOp) => void;
  onValueChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="flex gap-1.5">
      <Select
        value={op}
        onValueChange={(v) => {
          if (v) onOpChange(v as CompareOp);
        }}
      >
        <SelectTrigger className="h-8 w-16 shrink-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {COMPARE_OPS.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        className="h-8"
        inputMode="numeric"
        placeholder={placeholder ?? "Value"}
        value={value}
        onValueChange={onValueChange}
      />
    </div>
  );
}

export function CardFilterSheet({
  value,
  onApply,
  sets,
  trigger = "default",
}: {
  value: CardFilters;
  onApply: (next: CardFilters) => void;
  sets?: Array<{ id: string; name: string }>;
  trigger?: "default" | "icon";
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CardFilters>(value);

  function handleOpenChange(next: boolean) {
    if (next) setDraft(value);
    setOpen(next);
  }

  const activeCount = countActiveFilters(value);
  const draftCount = countActiveFilters(draft);

  const setQuery = useMemo(() => {
    const q = draft.setId.trim().toLowerCase();
    if (!q || !sets?.length) return sets ?? [];
    return sets.filter(
      (s) =>
        s.id.toLowerCase().includes(q) || s.name.toLowerCase().includes(q),
    );
  }, [draft.setId, sets]);

  function patch(partial: Partial<CardFilters>) {
    setDraft((prev) => ({ ...prev, ...partial }));
  }

  function apply() {
    onApply(draft);
    setOpen(false);
  }

  function reset() {
    setDraft(EMPTY_CARD_FILTERS);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger
        render={
          trigger === "icon" ? (
            <Button
              variant="outline"
              size="icon"
              className="relative size-10 shrink-0 rounded-xl"
              aria-label="Filters"
            >
              <Filter className="size-4" />
              {activeCount > 0 ? (
                <Badge
                  variant="default"
                  className="absolute -top-1 -right-1 h-4 min-w-4 justify-center px-1 text-[9px]"
                >
                  {activeCount}
                </Badge>
              ) : null}
            </Button>
          ) : (
            <Button variant="outline" size="sm" className="relative gap-1.5">
              <Filter className="size-3.5" />
              Filters
              {activeCount > 0 ? (
                <Badge
                  variant="default"
                  className="ml-0.5 h-5 min-w-5 justify-center px-1.5 text-[10px]"
                >
                  {activeCount}
                </Badge>
              ) : null}
            </Button>
          )
        }
      />
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-hidden p-0 sm:max-w-md"
        showCloseButton
      >
        <SheetHeader className="border-b bg-[oklch(0.97_0.01_200)] px-4 py-3">
          <SheetTitle>Card filters</SheetTitle>
          <SheetDescription>
            Narrow catalog search by gameplay rules or collection metadata.
          </SheetDescription>
        </SheetHeader>

        <Tabs
          defaultValue="gameplay"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 border-b px-4 pt-3">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="gameplay">Gameplay</TabsTrigger>
              <TabsTrigger value="collection">Collection</TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <TabsContent
              value="gameplay"
              className="mt-0 space-y-5 p-4 data-[hidden]:hidden"
            >
              <FilterRow label="Card type">
                <ChipGroup
                  options={CARD_TYPE_OPTIONS}
                  selected={draft.cardTypes}
                  onToggle={(v) =>
                    patch({
                      cardTypes: toggleInList(
                        draft.cardTypes,
                        v as CardFilters["cardTypes"][number],
                      ),
                    })
                  }
                />
              </FilterRow>

              <FilterRow label="Mechanic">
                <ChipGroup
                  options={MECHANIC_OPTIONS}
                  selected={draft.mechanics}
                  onToggle={(v) =>
                    patch({
                      mechanics: toggleInList(
                        draft.mechanics,
                        v as CardFilters["mechanics"][number],
                      ),
                    })
                  }
                />
              </FilterRow>

              <FilterRow label="Label">
                <ChipGroup
                  options={LABEL_OPTIONS}
                  selected={draft.labels}
                  onToggle={(v) =>
                    patch({
                      labels: toggleInList(
                        draft.labels,
                        v as CardFilters["labels"][number],
                      ),
                    })
                  }
                />
              </FilterRow>

              <FilterRow label="Type">
                <ChipGroup
                  options={TYPE_OPTIONS}
                  selected={draft.types}
                  onToggle={(v) =>
                    patch({ types: toggleInList(draft.types, v) })
                  }
                />
              </FilterRow>

              <FilterRow label="Stage">
                <ChipGroup
                  options={STAGE_OPTIONS}
                  selected={draft.stages}
                  onToggle={(v) =>
                    patch({ stages: toggleInList(draft.stages, v) })
                  }
                />
              </FilterRow>

              <FilterRow label="HP">
                <CompareField
                  op={draft.hpOp}
                  value={draft.hp}
                  onOpChange={(hpOp) => patch({ hpOp })}
                  onValueChange={(hp) => patch({ hp })}
                  placeholder="e.g. 120"
                />
              </FilterRow>

              <FilterRow label="Retreat">
                <CompareField
                  op={draft.retreatOp}
                  value={draft.retreat}
                  onOpChange={(retreatOp) => patch({ retreatOp })}
                  onValueChange={(retreat) => patch({ retreat })}
                  placeholder="0–4"
                />
              </FilterRow>
            </TabsContent>

            <TabsContent
              value="collection"
              className="mt-0 space-y-5 p-4 data-[hidden]:hidden"
            >
              <FilterRow label="Set">
                <div className="space-y-1.5">
                  <Input
                    placeholder="Set id or name…"
                    value={draft.setId}
                    onValueChange={(setId) => patch({ setId })}
                  />
                  {sets && draft.setId.trim() && setQuery.length > 0 ? (
                    <div className="max-h-28 overflow-auto rounded-md border bg-background">
                      {setQuery.slice(0, 8).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                          onClick={() => patch({ setId: s.id })}
                        >
                          <span className="truncate font-medium">{s.name}</span>
                          <span className="shrink-0 text-muted-foreground">
                            {s.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </FilterRow>

              <FilterRow label="Series">
                <ChipGroup
                  options={SERIES_OPTIONS.map((s) => s.label)}
                  selected={SERIES_OPTIONS.filter((s) =>
                    draft.seriesIds.includes(s.id),
                  ).map((s) => s.label)}
                  onToggle={(label) => {
                    const opt = SERIES_OPTIONS.find((s) => s.label === label);
                    if (!opt) return;
                    patch({
                      seriesIds: toggleInList(draft.seriesIds, opt.id),
                    });
                  }}
                />
              </FilterRow>

              <FilterRow label="Artist">
                <Input
                  placeholder="Illustrator name…"
                  value={draft.artist}
                  onValueChange={(artist) => patch({ artist })}
                />
              </FilterRow>

              <FilterRow label="Rarity">
                <ChipGroup
                  options={RARITY_OPTIONS.map((r) => r.id)}
                  selected={draft.rarities}
                  onToggle={(v) =>
                    patch({ rarities: toggleInList(draft.rarities, v) })
                  }
                />
              </FilterRow>

              <FilterRow label="Format">
                <Select
                  value={draft.format}
                  onValueChange={(v) => {
                    if (!v) return;
                    patch({
                      format: v as CardFilters["format"],
                    });
                  }}
                >
                  <SelectTrigger className="h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any format</SelectItem>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="expanded">Expanded</SelectItem>
                  </SelectContent>
                </Select>
              </FilterRow>

              <FilterRow label="Reg. mark">
                <Input
                  className="max-w-[6rem] uppercase"
                  maxLength={2}
                  placeholder="H"
                  value={draft.regulationMark}
                  onValueChange={(regulationMark) =>
                    patch({ regulationMark })
                  }
                />
              </FilterRow>
            </TabsContent>
          </ScrollArea>
        </Tabs>

        <SheetFooter className="flex-row items-center justify-between gap-2 border-t bg-card px-4 py-3 sm:flex-row">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={reset}
            disabled={draftCount === 0}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={apply}>
              Apply
              {draftCount > 0 ? ` (${draftCount})` : ""}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
