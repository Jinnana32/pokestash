"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";

type PreviewRow = {
  line: number;
  quantity: number;
  location: string;
  error?: string;
  resolvedCardId?: string;
  resolvedName?: string;
  cardId?: string;
  setId?: string;
  number?: string;
  name?: string;
};

type PreviewResponse = {
  total: number;
  matched: number;
  errors: number;
  rows: PreviewRow[];
  error?: string;
};

export function CsvImportDialog() {
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  async function run(mode: "preview" | "commit") {
    setBusy(true);
    try {
      const res = await fetch("/api/collection/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, mode }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Import failed");
      }
      setPreview(json);
      if (mode === "commit") {
        toast.success(`Imported ${json.imported} rows`);
        queryClient.invalidateQueries({ queryKey: ["collection"] });
        setOpen(false);
        setCsv("");
        setPreview(null);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setPreview(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button variant="outline">
            <FileUp className="size-4" />
            Import CSV
          </Button>
        }
      />
      <DialogContent className="flex max-h-[90vh] max-w-3xl flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import collection CSV</DialogTitle>
          <DialogDescription>
            Resolves rows through TCGdex. Prefer{" "}
            <code className="text-xs">card_id</code> (e.g.{" "}
            <code className="text-xs">sv03-125</code>); otherwise{" "}
            <code className="text-xs">set_id</code> +{" "}
            <code className="text-xs">number</code> or an exact name. Quantities
            add onto the same card + location.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            render={
              <a href="/api/collection/template" download>
                <Download className="size-3.5" />
                Download template
              </a>
            }
          />
          <Badge variant="outline">
            card_id,set_id,number,name,quantity,location,notes
          </Badge>
        </div>

        <Textarea
          className="min-h-40 font-mono text-xs"
          placeholder="Paste CSV contents here…"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!csv.trim() || busy}
            onClick={() => run("preview")}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            Preview match
          </Button>
          <Button
            disabled={!preview || preview.matched === 0 || busy}
            onClick={() => run("commit")}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            Confirm import
            {preview ? ` (${preview.matched})` : ""}
          </Button>
        </div>

        {preview ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {preview.matched} matched · {preview.errors} errors ·{" "}
              {preview.total} rows
            </p>
            <ScrollArea className="h-48 rounded-md border">
              <div className="space-y-1 p-3 text-xs">
                {preview.rows.map((row) => (
                  <div
                    key={row.line}
                    className={
                      row.error ? "text-destructive" : "text-foreground"
                    }
                  >
                    L{row.line}:{" "}
                    {row.error
                      ? row.error
                      : `${row.quantity}× ${row.resolvedName ?? row.name} → ${row.location}`}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
