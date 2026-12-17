"use client";

import { Check, ChevronDown, ListFilter } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  COLLECTION_SORT_KEYS,
  COLLECTION_SORT_LABELS,
  type CollectionSortKey,
} from "@/lib/collection/sort";
import { cn } from "@/lib/utils";

const DEFAULT_SORT: CollectionSortKey[] = ["updated"];

export function CollectionSortControls({
  value,
  onChange,
  className,
}: {
  value: CollectionSortKey[];
  onChange: (keys: CollectionSortKey[]) => void;
  className?: string;
}) {
  const keys = value.length ? value : DEFAULT_SORT;
  const summary = keys.map((key) => COLLECTION_SORT_LABELS[key]).join(" → ");

  function toggle(key: CollectionSortKey) {
    if (keys.includes(key)) {
      const next = keys.filter((k) => k !== key);
      onChange(next.length ? next : DEFAULT_SORT);
      return;
    }
    const onlyDefault = keys.length === 1 && keys[0] === "updated";
    if (onlyDefault && key !== "updated") {
      onChange([key]);
      return;
    }
    onChange([...keys, key]);
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={cn(
              "h-10 w-full min-w-0 justify-between gap-2 px-2.5 font-normal sm:h-8 sm:w-auto sm:max-w-[18rem]",
              className,
            )}
            aria-label={`Sort collection: ${summary}`}
          />
        }
      >
        <ListFilter className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-left text-sm">
          {summary}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2" side="bottom">
        <div className="px-1.5 py-1">
          <PopoverTitle>Sort by</PopoverTitle>
          <PopoverDescription>
            Pick one or more. The order you select is the sort order.
          </PopoverDescription>
        </div>
        <ul className="mt-1 space-y-0.5">
          {COLLECTION_SORT_KEYS.map((key) => {
            const selectedIndex = keys.indexOf(key);
            const selected = selectedIndex >= 0;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  aria-pressed={selected}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-sm transition-colors",
                    selected ? "bg-muted/80" : "hover:bg-muted/50",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input",
                    )}
                    aria-hidden
                  >
                    {selected ? <Check className="size-3" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    {COLLECTION_SORT_LABELS[key]}
                  </span>
                  {selected ? (
                    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                      {selectedIndex + 1}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
