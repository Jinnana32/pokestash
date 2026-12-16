"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function CoinFlipDialog({
  open,
  result,
  flipKey,
  onOpenChange,
  onFlip,
}: {
  open: boolean;
  result: "heads" | "tails" | null;
  flipKey: number;
  onOpenChange: (open: boolean) => void;
  onFlip: () => void;
}) {
  const landed = result === "tails" ? "tails" : "heads";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[min(100%-1.5rem,22rem)] overflow-visible border border-[#FF275E]/30 bg-[#0B1220] text-white sm:max-w-[22rem] [&_[data-slot=dialog-close]]:text-white [&_[data-slot=dialog-close]]:hover:bg-white/10"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="text-white">Coin flip</DialogTitle>
          <DialogDescription className="text-[#A6B0C2]">
            Flip again or close whenever you&apos;ve seen the result.
          </DialogDescription>
        </DialogHeader>

        <div className="nj-coin-scene flex flex-col items-center gap-5 py-2">
          <div className="relative flex h-[248px] w-full items-end justify-center">
            <div
              key={flipKey}
              className={cn("nj-coin", landed === "heads" ? "nj-coin-heads" : "nj-coin-tails")}
              aria-hidden
            >
              <div className="nj-coin-face nj-coin-face-heads" />
              <div className="nj-coin-face nj-coin-face-tails">
                <div className="nj-coin-art">
                  <TailsMark />
                </div>
              </div>
            </div>
            <div key={`shadow-${flipKey}`} className="nj-coin-shadow" />
          </div>

          <p
            key={`result-${flipKey}`}
            className={cn(
              "nj-coin-result text-center text-2xl font-semibold tracking-[0.28em]",
              landed === "heads" ? "text-[#FF275E]" : "text-[#00E5FF]",
            )}
          >
            {landed.toUpperCase()}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button
            className="bg-[#FF275E] text-white hover:bg-[#FF275E]/85"
            onClick={onFlip}
          >
            Flip again
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TailsMark() {
  return (
    <svg viewBox="0 0 148 148" className="h-full w-full" aria-hidden>
      <circle cx="74" cy="74" r="48" fill="none" stroke="#00E5FF" strokeWidth="3" />
      <circle cx="68" cy="74" r="26" fill="#00E5FF" />
      <circle cx="80" cy="70" r="20" fill="#08060c" />
      <rect x="70" y="90" width="8" height="8" fill="#FF275E" transform="rotate(45 74 94)" />
    </svg>
  );
}
