"use client";

import { useState } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { DraftPage } from "@/lib/binders/draft";
import { cn } from "@/lib/utils";

export function BinderPagesPanel({
  pages,
  currentIndex,
  onSelect,
  onAdd,
  onDelete,
  onRename,
  onMove,
}: {
  pages: DraftPage[];
  currentIndex: number;
  onSelect: (index: number) => void;
  onAdd: () => void;
  onDelete: (pageId: string) => void;
  onRename: (pageId: string, name: string) => void;
  onMove: (from: number, to: number) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = pages.findIndex((p) => p.id === active.id);
    const to = pages.findIndex((p) => p.id === over.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <h3 className="text-sm font-semibold">
          Pages <span className="font-normal text-muted-foreground">({pages.length})</span>
        </h3>
        <Button variant="outline" size="xs" onClick={onAdd}>
          <Plus />
          Add Page
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1">
              {pages.map((page, index) => (
                <SortablePageItem
                  key={page.id}
                  page={page}
                  index={index}
                  total={pages.length}
                  active={index === currentIndex}
                  onSelect={() => onSelect(index)}
                  onDelete={() => onDelete(page.id)}
                  onRename={(name) => onRename(page.id, name)}
                  onMove={(to) => onMove(index, to)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      </div>
      <p className="flex items-center gap-1.5 border-t px-3 py-2 text-[11px] text-muted-foreground">
        <GripVertical className="size-3.5" />
        Drag to reorder pages.
      </p>
    </div>
  );
}

function SortablePageItem({
  page,
  index,
  total,
  active,
  onSelect,
  onDelete,
  onRename,
  onMove,
}: {
  page: DraftPage;
  index: number;
  total: number;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
  onMove: (to: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: page.id });
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(page.name ?? "");
  const filled = page.slots.filter(Boolean).length;
  const label = page.name || `Page ${index + 1}`;

  function commitRename() {
    onRename(name.trim());
    setRenaming(false);
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 transition-colors",
        active ? "border-primary/40 bg-primary/8" : "border-transparent hover:bg-muted/60",
        isDragging && "z-10 border-primary/40 bg-card shadow-md",
      )}
    >
      <button
        type="button"
        className="cursor-grab touch-none rounded p-0.5 text-muted-foreground hover:text-foreground"
        aria-label={`Reorder ${label}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-3.5" />
      </button>

      <button
        type="button"
        onClick={onSelect}
        className="grid shrink-0 grid-cols-3 gap-px rounded-sm bg-border/60 p-0.5"
        aria-label={`Open ${label}`}
      >
        {page.slots.map((slot, i) => (
          <span
            key={i}
            className={cn("h-2 w-1.5 rounded-[1px]", slot ? "bg-primary/70" : "bg-background")}
          />
        ))}
      </button>

      {renaming ? (
        <Input
          autoFocus
          className="h-7 flex-1 text-xs"
          value={name}
          placeholder={`Page ${index + 1}`}
          onValueChange={setName}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") {
              setName(page.name ?? "");
              setRenaming(false);
            }
          }}
        />
      ) : (
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          <div className={cn("truncate text-sm", active && "font-medium")}>{label}</div>
          <div className="text-[11px] text-muted-foreground">
            {filled}/{page.slots.length} cards
          </div>
        </button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-xs" aria-label={`${label} actions`}>
              <MoreVertical />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem
            onClick={() => {
              setName(page.name ?? "");
              setRenaming(true);
            }}
          >
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === 0} onClick={() => onMove(index - 1)}>
            <ArrowUp />
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === total - 1} onClick={() => onMove(index + 1)}>
            <ArrowDown />
            Move down
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={total <= 1} onClick={onDelete}>
            <Trash2 />
            Delete page
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
