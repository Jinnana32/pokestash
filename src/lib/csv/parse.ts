import Papa from "papaparse";

import type { CollectionLocation } from "@/lib/types/database";

import { CSV_HEADERS } from "./template";

export type CsvRowInput = {
  card_id?: string;
  set_id?: string;
  number?: string;
  name?: string;
  quantity?: string | number;
  location?: string;
  notes?: string;
};

export type ParsedImportRow = {
  line: number;
  cardId?: string;
  setId?: string;
  number?: string;
  name?: string;
  quantity: number;
  location: CollectionLocation;
  notes?: string;
  error?: string;
  resolvedCardId?: string;
  resolvedName?: string;
};

const LOCATIONS: CollectionLocation[] = ["binder", "stash", "bulk"];

function normalizeLocation(value?: string): CollectionLocation | null {
  if (!value || !value.trim()) return "binder";
  const v = value.trim().toLowerCase();
  return LOCATIONS.includes(v as CollectionLocation)
    ? (v as CollectionLocation)
    : null;
}

export function parseCollectionCsv(text: string): ParsedImportRow[] {
  const parsed = Papa.parse<CsvRowInput>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  if (parsed.errors.length) {
    throw new Error(parsed.errors[0]?.message || "CSV parse failed");
  }

  const headers = parsed.meta.fields ?? [];
  const missingRequired = ["quantity"].filter((h) => !headers.includes(h));
  if (missingRequired.length) {
    throw new Error(
      `CSV missing required columns: ${missingRequired.join(", ")}. Expected: ${CSV_HEADERS.join(", ")}`,
    );
  }

  return parsed.data.map((row, index) => {
    const line = index + 2;
    const quantity = Number(row.quantity);
    const location = normalizeLocation(row.location);
    const cardId = row.card_id?.trim() || undefined;
    const setId = row.set_id?.trim() || undefined;
    const number = row.number?.trim() || undefined;
    const name = row.name?.trim() || undefined;

    let error: string | undefined;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      error = "quantity must be a positive number";
    } else if (!location) {
      error = "location must be binder, stash, or bulk";
    } else if (!cardId && !(setId && number) && !name) {
      error = "provide card_id, or set_id+number, or name";
    }

    return {
      line,
      cardId,
      setId,
      number,
      name,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      location: location ?? "binder",
      notes: row.notes?.trim() || undefined,
      error,
    };
  });
}
