import Image from "next/image";

import { cn } from "@/lib/utils";

const ENERGY_TYPES = new Set([
  "Grass",
  "Fire",
  "Water",
  "Lightning",
  "Psychic",
  "Fighting",
  "Darkness",
  "Metal",
  "Fairy",
  "Dragon",
  "Colorless",
]);

export function EnergyIcon({
  type,
  size = "sm",
  className,
}: {
  type: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const px = size === "md" ? 20 : 16;
  if (!ENERGY_TYPES.has(type)) {
    return (
      <span
        title={type}
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-muted-foreground font-bold text-white",
          size === "md" ? "size-5 text-[9px]" : "size-4 text-[8px]",
          className,
        )}
      >
        {type.slice(0, 1)}
      </span>
    );
  }

  return (
    <Image
      src={`/energy/${type.toLowerCase()}.png`}
      alt={type}
      title={type}
      width={px}
      height={px}
      className={cn("inline-block shrink-0", size === "md" ? "size-5" : "size-4", className)}
    />
  );
}

export function EnergyCost({
  cost,
  size = "sm",
}: {
  cost: string[];
  size?: "sm" | "md";
}) {
  if (!cost.length) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {cost.map((type, index) => (
        <EnergyIcon key={`${type}-${index}`} type={type} size={size} />
      ))}
    </span>
  );
}
