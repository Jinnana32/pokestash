import {
  COLLECTION_LOCATION_LABELS,
  collectionLocationBadgeClass,
} from "@/lib/collection/location-style";
import type { CollectionLocation } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function CollectionLocationBadge({
  location,
  className,
}: {
  location: CollectionLocation;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-semibold",
        collectionLocationBadgeClass(location),
        className,
      )}
    >
      {COLLECTION_LOCATION_LABELS[location]}
    </span>
  );
}