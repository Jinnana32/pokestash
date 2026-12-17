import { cn } from "@/lib/utils";

export function PokeSashWordmark({ className }: { className?: string }) {
  return (
    <img
      src="/brand/poke-sash-wordmark.svg"
      alt="Poke Sash TCG"
      className={cn("h-auto w-full", className)}
    />
  );
}
