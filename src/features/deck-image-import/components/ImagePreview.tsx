"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import type { Box, DetectedCell, ManualGrid } from "../types/deckRecognition";

export type CellTone = "matched" | "review" | "unmatched" | "removed";

const TONES: Record<CellTone, string> = {
  matched: "border-emerald-500 bg-emerald-500/10",
  review: "border-amber-500 bg-amber-500/15",
  unmatched: "border-red-500 bg-red-500/20",
  removed: "border-zinc-400 border-dashed bg-zinc-900/40",
};

function pct(value: number, total: number) {
  return `${(value / total) * 100}%`;
}

function ManualGridTool({
  width,
  height,
  onSubmit,
  onCancel,
}: {
  width: number;
  height: number;
  onSubmit: (grid: ManualGrid) => void;
  onCancel?: () => void;
}) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [rows, setRows] = useState("3");
  const [cols, setCols] = useState("8");
  const [lastRow, setLastRow] = useState("");

  function point(event: ReactPointerEvent) {
    const rect = surfaceRef.current!.getBoundingClientRect();
    return {
      x: Math.min(Math.max(((event.clientX - rect.left) / rect.width) * width, 0), width),
      y: Math.min(Math.max(((event.clientY - rect.top) / rect.height) * height, 0), height),
    };
  }

  const r = Number(rows);
  const c = Number(cols);
  const last = lastRow ? Number(lastRow) : undefined;
  const valid =
    !!box &&
    box.w > 20 &&
    box.h > 20 &&
    Number.isInteger(r) &&
    Number.isInteger(c) &&
    r >= 1 &&
    c >= 1 &&
    r <= 12 &&
    c <= 16 &&
    (last === undefined || (Number.isInteger(last) && last >= 1 && last <= c));

  return (
    <>
      <div
        ref={surfaceRef}
        className="absolute inset-0 cursor-crosshair touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = point(e);
          setAnchor(p);
          setBox({ x: p.x, y: p.y, w: 0, h: 0 });
        }}
        onPointerMove={(e) => {
          if (!anchor) return;
          const p = point(e);
          setBox({
            x: Math.min(anchor.x, p.x),
            y: Math.min(anchor.y, p.y),
            w: Math.abs(p.x - anchor.x),
            h: Math.abs(p.y - anchor.y),
          });
        }}
        onPointerUp={() => setAnchor(null)}
      >
        {box && box.w > 0 ? (
          <div
            className="pointer-events-none absolute border-2 border-primary bg-primary/10"
            style={{ left: pct(box.x, width), top: pct(box.y, height), width: pct(box.w, width), height: pct(box.h, height) }}
          >
            {valid
              ? Array.from({ length: r * c }, (_, i) => {
                  const row = Math.floor(i / c);
                  const col = i % c;
                  if (row === r - 1 && last !== undefined && col >= last) return null;
                  return (
                    <span
                      key={i}
                      className="absolute border border-primary/60"
                      style={{ left: pct(col, c), top: pct(row, r), width: pct(1, c), height: pct(1, r) }}
                    />
                  );
                })
              : null}
          </div>
        ) : null}
      </div>
      <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-end gap-2 rounded-lg border bg-background/95 p-2 text-xs shadow-sm">
        <p className="w-full text-muted-foreground">
          {box && box.w > 20 ? "Set the grid size, then apply." : "Drag a rectangle around the deck cards only."}
        </p>
        <label className="flex flex-col gap-0.5">
          Rows
          <Input value={rows} onValueChange={setRows} inputMode="numeric" className="h-7 w-14" />
        </label>
        <label className="flex flex-col gap-0.5">
          Columns
          <Input value={cols} onValueChange={setCols} inputMode="numeric" className="h-7 w-14" />
        </label>
        <label className="flex flex-col gap-0.5">
          Cards in last row
          <Input value={lastRow} onValueChange={setLastRow} inputMode="numeric" placeholder="All" className="h-7 w-20" />
        </label>
        <span className="ml-auto flex gap-1.5">
          {onCancel ? (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={!valid}
            onClick={() => box && onSubmit({ box, rows: r, cols: c, lastRowCount: last })}
          >
            Apply grid
          </Button>
        </span>
      </div>
    </>
  );
}

export function ImagePreview({
  src,
  width,
  height,
  cells,
  toneOf,
  activeCell,
  onCellClick,
  manualGrid,
  onManualGrid,
  onCancelManualGrid,
  className,
}: {
  src: string;
  width: number;
  height: number;
  cells?: DetectedCell[];
  toneOf?: (cellIndex: number) => CellTone;
  activeCell?: number | null;
  onCellClick?: (cellIndex: number) => void;
  manualGrid?: boolean;
  onManualGrid?: (grid: ManualGrid) => void;
  onCancelManualGrid?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg border bg-muted", className)}>
      <Image
        src={src}
        alt="Uploaded deck image"
        width={width}
        height={height}
        unoptimized
        className="block h-auto w-full select-none"
        draggable={false}
      />
      {!manualGrid
        ? cells?.map((cell) => (
            <button
              key={cell.index}
              type="button"
              aria-label={`Card ${cell.index + 1}`}
              onClick={() => onCellClick?.(cell.index)}
              className={cn(
                "absolute rounded-[3px] border-2 transition",
                TONES[toneOf?.(cell.index) ?? "review"],
                activeCell === cell.index && "ring-2 ring-primary ring-offset-1",
              )}
              style={{
                left: pct(cell.sourceBox.x, width),
                top: pct(cell.sourceBox.y, height),
                width: pct(cell.sourceBox.w, width),
                height: pct(cell.sourceBox.h, height),
              }}
            />
          ))
        : null}
      {manualGrid && onManualGrid ? (
        <ManualGridTool width={width} height={height} onSubmit={onManualGrid} onCancel={onCancelManualGrid} />
      ) : null}
    </div>
  );
}
