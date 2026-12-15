"use client";

import { Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { RecognitionStage } from "../types/deckRecognition";

const STAGES: { id: RecognitionStage; label: string }[] = [
  { id: "preparing", label: "Preparing image" },
  { id: "detecting", label: "Finding cards and quantities" },
  { id: "matching", label: "Matching artwork to the card catalog" },
  { id: "verifying", label: "Comparing close matches in detail" },
  { id: "reading", label: "Reading text" },
];

export function RecognitionProgress({
  stage,
  done,
  total,
  onCancel,
}: {
  stage: RecognitionStage | null;
  done: number;
  total: number;
  onCancel: () => void;
}) {
  const current = STAGES.findIndex((s) => s.id === stage);
  const percent = total > 0 ? Math.round((done / total) * 100) : null;

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-4" aria-live="polite">
      <ol className="space-y-2">
        {STAGES.map((s, i) => {
          const state = i < current ? "done" : i === current ? "active" : "todo";
          return (
            <li key={s.id} className="flex items-center gap-2.5 text-sm">
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border",
                  state === "done" && "border-emerald-500 bg-emerald-500 text-white",
                  state === "active" && "border-primary text-primary",
                  state === "todo" && "text-muted-foreground/50",
                )}
              >
                {state === "done" ? (
                  <Check className="size-3" />
                ) : state === "active" ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : null}
              </span>
              <span className={cn(state === "todo" ? "text-muted-foreground" : "font-medium")}>{s.label}</span>
              {state === "active" && total > 0 ? (
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  {done}/{total}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      {percent !== null ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Everything runs on this device.</p>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
