import Image from "next/image";
import { BookOpen, Globe, Link2, Lock } from "lucide-react";

import type { BinderVisibility, SlotAvailability } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const VISIBILITY_META: Record<
  BinderVisibility,
  { label: string; icon: typeof Globe; className: string }
> = {
  private: {
    label: "Private",
    icon: Lock,
    className: "bg-muted text-muted-foreground",
  },
  unlisted: {
    label: "Unlisted",
    icon: Link2,
    className: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  },
  public: {
    label: "Public",
    icon: Globe,
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  },
};

export function VisibilityBadge({
  visibility,
  className,
}: {
  visibility: BinderVisibility;
  className?: string;
}) {
  const meta = VISIBILITY_META[visibility];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        meta.className,
        className,
      )}
    >
      <Icon className="size-3" />
      {meta.label}
    </span>
  );
}

export function VisibilityIcon({
  visibility,
  className,
}: {
  visibility: BinderVisibility;
  className?: string;
}) {
  const Icon = VISIBILITY_META[visibility].icon;
  return <Icon className={className} />;
}

const AVAILABILITY_META: Record<SlotAvailability, { label: string; className: string }> = {
  showcase: { label: "Showcase", className: "bg-muted text-muted-foreground" },
  trade: { label: "For trade", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200" },
  sale: { label: "For sale", className: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200" },
};

export function AvailabilityBadge({
  availability,
  className,
}: {
  availability: SlotAvailability;
  className?: string;
}) {
  const meta = AVAILABILITY_META[availability];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

/** Cover art, or a leather-binder placeholder when no cover is set. */
export function BinderCover({
  src,
  name,
  className,
  sizes = "160px",
  placeholderIcon: PlaceholderIcon = BookOpen,
}: {
  src: string | null | undefined;
  name: string;
  className?: string;
  sizes?: string;
  placeholderIcon?: typeof BookOpen;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg bg-[oklch(0.3_0.03_220)] shadow-sm ring-1 ring-black/5",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={`${name} cover`}
          fill
          sizes={sizes}
          className="object-cover object-top"
          unoptimized
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,oklch(0.45_0.08_200),oklch(0.26_0.03_225))]">
          <div className="absolute inset-y-0 left-0 w-2 bg-primary/70" />
          <PlaceholderIcon className="size-1/4 text-white/40" />
        </div>
      )}
    </div>
  );
}
