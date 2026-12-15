import type { LimitlessDecklist } from "@/lib/limitless/client";

export type ImportSection = keyof LimitlessDecklist;

export type ImportCardPreview = {
  id: string;
  name: string;
  setId: string;
  setName: string | null;
  setCode: string;
  number: string;
  supertype: string;
  imageSmall: string | null;
};

export type ImportEntry = {
  key: string;
  count: number;
  name: string;
  set: string;
  number: string;
  section: ImportSection;
  card: ImportCardPreview | null;
};

export type ParsedImport = {
  title: string;
  sourceUrl: string | null;
  entries: ImportEntry[];
};

export function sectionForSupertype(supertype: string, fallback: ImportSection): ImportSection {
  if (/pok[eé]mon/i.test(supertype)) return "pokemon";
  if (/trainer/i.test(supertype)) return "trainer";
  if (/energy/i.test(supertype)) return "energy";
  return fallback;
}
