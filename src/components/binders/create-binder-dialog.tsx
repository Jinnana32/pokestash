"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageIcon, Loader2, Plus } from "lucide-react";

import { BinderCover } from "@/components/binders/binder-bits";
import { CoverPickerDialog } from "@/components/binders/cover-picker-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateBinder } from "@/hooks/use-binders";
import { VISIBILITY_OPTIONS } from "@/lib/binders/draft";
import type { BinderVisibility } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function CreateBinderDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const create = useCreateBinder();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<BinderVisibility>("private");
  const [cover, setCover] = useState<string | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);

  function reset() {
    setName("");
    setDescription("");
    setVisibility("private");
    setCover(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const binder = await create.mutateAsync({
      name,
      description,
      visibility,
      coverImageUrl: cover,
    });
    reset();
    onOpenChange(false);
    router.push(`/binders/${binder.id}/edit`);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleCreate} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Create binder</DialogTitle>
              <DialogDescription>
                Give it a name. You can fill pages from your collection next.
              </DialogDescription>
            </DialogHeader>

            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setCoverOpen(true)}
                className="group relative shrink-0"
                aria-label="Choose cover"
              >
                <BinderCover src={cover} name={name || "New binder"} className="h-28 w-20" />
                <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 text-white opacity-0 transition group-hover:opacity-100">
                  <ImageIcon className="size-4" />
                </span>
              </button>
              <div className="grid min-w-0 flex-1 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="binder-name">Name</Label>
                  <Input
                    id="binder-name"
                    autoFocus
                    required
                    maxLength={80}
                    placeholder="Illustration Rare Collection"
                    value={name}
                    onValueChange={setName}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="binder-description">
                    Description <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Textarea
                    id="binder-description"
                    maxLength={280}
                    placeholder="What's this binder for?"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Visibility</Label>
              <div className="grid grid-cols-3 gap-2">
                {VISIBILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVisibility(opt.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left transition-colors",
                      visibility === opt.id
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "hover:border-primary/40",
                    )}
                  >
                    <div className="text-sm font-medium">{opt.label}</div>
                    <div className="text-[11px] text-muted-foreground">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>
                {create.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Create binder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <CoverPickerDialog
        open={coverOpen}
        onOpenChange={setCoverOpen}
        value={cover}
        onSelect={setCover}
      />
    </>
  );
}
