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
      return "bg-sky-100 text-sky-950 ring-1 ring-inset ring-sky-300/70 dark:bg-sky-500/20 dark:text-sky-100 dark:ring-sky-400/40";
    case "stash":
      return "bg-violet-100 text-violet-950 ring-1 ring-inset ring-violet-300/70 dark:bg-violet-500/20 dark:text-violet-100 dark:ring-violet-400/40";
    case "bulk":
      return "bg-amber-100 text-amber-950 ring-1 ring-inset ring-amber-300/70 dark:bg-amber-500/20 dark:text-amber-100 dark:ring-amber-400/40";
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