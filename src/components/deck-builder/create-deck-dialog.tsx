"use client";

import { useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  ImageUp,
  Link2,
  Loader2,
  Pencil,
  Trophy,
} from "lucide-react";

import {
  IMPORT_COPY,
  ImportDeckPanel,
} from "@/components/deck-builder/import-deck-dialog";
import {
  TOURNAMENT_LIST_DESCRIPTION,
  TournamentListPanel,
} from "@/components/deck-builder/tournament-list-dialog";
import {
  IMAGE_IMPORT_COPY,
  ImageImportPanel,
} from "@/features/deck-image-import/components/ImageImportPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { useCreateDeck } from "@/hooks/use-decks";
import type { DeckFormat } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export type CreateDeckView = "choose" | "tournament" | "import" | "image" | "scratch";
type Flow = Exclude<CreateDeckView, "choose">;

const FORMAT_LABELS: Record<DeckFormat, string> = {
  standard: "Standard",
  expanded: "Expanded",
};

const OPTIONS: {
  view: Flow;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
  badge?: string;
}[] = [
  {
    view: "tournament",
    title: "Start from Tournament List",
    description:
      "Browse proven competitive decks from official events and tournament results.",
    icon: Trophy,
    tone: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/25",
    badge: "Popular",
  },
  {
    view: "import",
    title: "Import an Existing Deck",
    description:
      "Paste a Limitless link or a TCG Live deck export to import a list.",
    icon: Link2,
    tone: "bg-primary/10 text-primary ring-primary/15",
  },
  {
    view: "image",
    title: IMAGE_IMPORT_COPY.upload.title,
    description: IMAGE_IMPORT_COPY.upload.description,
    icon: ImageUp,
    tone: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/25",
  },
  {
    view: "scratch",
    title: "Build from Scratch",
    description:
      "Start with an empty deck and add cards from your collection or the card database.",
    icon: Pencil,
    tone: "bg-muted text-foreground/70 ring-border",
  },
];

function OptionRow({
  option,
  onSelect,
}: {
  option: (typeof OPTIONS)[number];
  onSelect: () => void;
}) {
  const Icon = option.icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition outline-none hover:border-primary/40 hover:bg-primary/[0.03] focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20 sm:gap-4 sm:p-4"
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full ring-1 sm:size-11",
          option.tone,
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{option.title}</span>
          {option.badge ? (
            <Badge className="h-5 bg-emerald-50 px-1.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200">
              {option.badge}
            </Badge>
          ) : null}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
          {option.description}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </button>
  );
}

function ScratchForm({
  name,
  format,
  onNameChange,
  onFormatChange,
  onCancel,
  onCreated,
}: {
  name: string;
  format: DeckFormat;
  onNameChange: (name: string) => void;
  onFormatChange: (format: DeckFormat) => void;
  onCancel: () => void;
  onCreated: () => void;
}) {
  const router = useRouter();
  const createDeck = useCreateDeck();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        createDeck.mutate(
          { name: name.trim() || "Untitled deck", format },
          {
            onSuccess: (deck) => {
              onCreated();
              router.push(`/decks/${deck.id}`);
            },
          },
        );
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="new-deck-name">Deck name</Label>
        <Input
          id="new-deck-name"
          autoFocus
          value={name}
          onValueChange={onNameChange}
          placeholder="Enter a deck name, e.g. N's Zoroark"
          maxLength={80}
        />
      </div>
      <div className="space-y-2">
        <Label>Format</Label>
        <Select
          value={format}
          onValueChange={(v) => onFormatChange((v ?? "standard") as DeckFormat)}
        >
          <SelectTrigger className="w-full">
            <SelectValue>{(v: DeckFormat) => FORMAT_LABELS[v]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="standard">Standard</SelectItem>
            <SelectItem value="expanded">Expanded</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={createDeck.isPending}>
          {createDeck.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : null}
          Create Deck
        </Button>
      </div>
    </form>
  );
}

/**
 * One modal for every way to start a deck. Remount it (via `key`) for each open
 * so the option picker always comes first.
 */
export function CreateDeckDialog({
  open,
  onOpenChange,
  initialView = "choose",
  importInput = "",
  autoStartImport = false,
  defaultFormat = "standard",
  pasteShortcut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialView?: CreateDeckView;
  importInput?: string;
  autoStartImport?: boolean;
  defaultFormat?: DeckFormat;
  pasteShortcut?: string | null;
}) {
  const [view, setView] = useState<CreateDeckView>(initialView);
  const [visited, setVisited] = useState<Set<Flow>>(
    () => new Set(initialView === "choose" ? [] : [initialView]),
  );
  const [reviewing, setReviewing] = useState(false);
  const [imageReviewing, setImageReviewing] = useState(false);
  const [scratchName, setScratchName] = useState("");
  const [scratchFormat, setScratchFormat] = useState<DeckFormat>(defaultFormat);

  function go(next: CreateDeckView) {
    setView(next);
    if (next !== "choose" && !visited.has(next))
      setVisited(new Set(visited).add(next));
  }

  const close = () => onOpenChange(false);
  const back = () => go("choose");

  const header =
    view === "tournament"
      ? {
          title: "Start from a Tournament List",
          description: TOURNAMENT_LIST_DESCRIPTION,
        }
      : view === "import"
        ? reviewing
          ? IMPORT_COPY.review
          : IMPORT_COPY.paste
        : view === "image"
          ? imageReviewing
            ? IMAGE_IMPORT_COPY.review
            : IMAGE_IMPORT_COPY.upload
        : view === "scratch"
          ? {
              title: "Build from Scratch",
              description: "Create an empty deck and start adding cards.",
            }
          : {
              title: "Create a Deck",
              description: "Choose how you'd like to start building your deck.",
            };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90dvh] max-w-[calc(100%-1rem)] flex-col gap-4 overflow-hidden p-4 sm:p-5",
          view === "choose" && "sm:max-w-xl",
          view === "scratch" && "sm:max-w-md",
          view === "import" &&
            (reviewing ? "h-[90dvh] sm:max-w-3xl" : "sm:max-w-xl"),
          view === "image" &&
            (imageReviewing ? "h-[90dvh] sm:max-w-6xl" : "sm:max-w-2xl"),
          view === "tournament" && "h-[90dvh] sm:max-w-5xl",
        )}
      >
        <DialogHeader className="flex-row items-start gap-2 pr-8">
          {view !== "choose" ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={back}
              aria-label="Back to deck options"
              className="-ml-1 shrink-0"
            >
              <ArrowLeft className="size-4" />
            </Button>
          ) : null}
          <div className="min-w-0 space-y-1.5">
            <DialogTitle className="text-lg font-semibold">
              {header.title}
            </DialogTitle>
            <DialogDescription>{header.description}</DialogDescription>
          </div>
        </DialogHeader>

        {view === "choose" ? (
          <div className="flex flex-col gap-2.5">
            {OPTIONS.map((option) => (
              <OptionRow
                key={option.view}
                option={option}
                onSelect={() => go(option.view)}
              />
            ))}
            <p className="pt-1 text-center text-xs text-muted-foreground">
              Tip: copy a Limitless link and press{" "}
              <kbd className="rounded border bg-muted px-1 py-px font-sans text-[11px] text-foreground">
                {pasteShortcut ?? "⌘V / Ctrl+V"}
              </kbd>{" "}
              on the Decks page to import it instantly.
            </p>
          </div>
        ) : null}

        {visited.has("tournament") ? (
          <div
            className={cn(
              "min-h-0 flex-1 flex-col",
              view === "tournament" ? "flex" : "hidden",
            )}
          >
            <TournamentListPanel
              defaultFormat={defaultFormat}
              onCreated={close}
            />
          </div>
        ) : null}

        {visited.has("import") ? (
          <div
            className={cn(
              "min-h-0 flex-1 flex-col",
              view === "import" ? "flex" : "hidden",
            )}
          >
            <ImportDeckPanel
              initialInput={importInput}
              autoStart={autoStartImport}
              defaultFormat={defaultFormat}
              onReviewChange={setReviewing}
              onCreated={close}
              onCancel={back}
            />
          </div>
        ) : null}

        {visited.has("image") ? (
          <div
            className={cn(
              "min-h-0 flex-1 flex-col overflow-y-auto",
              view === "image" ? "flex" : "hidden",
            )}
          >
            <ImageImportPanel
              active={view === "image"}
              defaultFormat={defaultFormat}
              onReviewChange={setImageReviewing}
              onCreated={close}
              onCancel={back}
            />
          </div>
        ) : null}

        {view === "scratch" ? (
          <ScratchForm
            name={scratchName}
            format={scratchFormat}
            onNameChange={setScratchName}
            onFormatChange={setScratchFormat}
            onCancel={back}
            onCreated={close}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
