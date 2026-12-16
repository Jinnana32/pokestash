import type { CollectionLocation } from "@/lib/types/database";

export const COLLECTION_LOCATION_LABELS: Record<CollectionLocation, string> = {
  binder: "Binder",
  stash: "Stash",
  bulk: "Bulk",
};

/** Badge on card thumbnails / list rows */
export function collectionLocationBadgeClass(location: CollectionLocation) {
  switch (location) {
    case "binder":
      return "bg-sky-100 text-sky-950 ring-1 ring-inset ring-sky-300/70";
    case "stash":
      return "bg-violet-100 text-violet-950 ring-1 ring-inset ring-violet-300/70";
    case "bulk":
      return "bg-amber-100 text-amber-950 ring-1 ring-inset ring-amber-300/70";
  }
}

/** Selected pill / toggle segment */
export function collectionLocationEmphasisClass(location: CollectionLocation) {
  switch (location) {
    case "binder":
      return "bg-sky-600 text-white shadow-sm";
    case "stash":
      return "bg-violet-600 text-white shadow-sm";
    case "bulk":
      return "bg-amber-600 text-white shadow-sm";
  }
}