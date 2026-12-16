"use client";

import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const KEYS = [
  { k: "1–9", v: "Draw" },
  { k: "S", v: "Shuffle" },
  { k: "V", v: "View deck" },
  { k: "Alt+#", v: "Peek top" },
  { k: "A", v: "Active" },
  { k: "B", v: "Bench" },
  { k: "H", v: "Hand" },
  { k: "D", v: "Discard" },
  { k: "X", v: "Play Area" },
  { k: "G", v: "Stadium" },
  { k: "T / M", v: "Top / bottom" },
  { k: "P", v: "Prizes" },
  { k: "Q / E", v: "Attach / Evolve" },
  { k: "U", v: "Marker" },
  { k: "Esc", v: "Cancel" },
] as const;

export function PlayGuideDialog({
  open,
  onOpenChange,
  layout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: "desktop" | "mobile";
}) {
  const mobile = layout === "mobile";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="fixed inset-0 top-0 left-0 z-[90] flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-[#080D18] p-0 text-white sm:max-w-none data-open:zoom-in-[1] data-closed:zoom-out-[1]"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-[#FF275E]/25 bg-[#0B1220] px-3 py-2.5 pt-[max(0.7rem,env(safe-area-inset-top))] sm:px-6">
          <span className="relative size-8 overflow-hidden rounded-md">
            <Image
              src="/nightjoker/emblem.jpg"
              alt=""
              fill
              sizes="32px"
              className="object-cover mix-blend-lighten"
            />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-[15px] font-black tracking-tight text-white">
              Night<span className="text-[#FF275E]">Joker</span>
              <span className="ml-2 align-middle text-[9px] font-semibold tracking-[0.28em] text-[#A6B0C2]">
                TABLE
              </span>
            </DialogTitle>
            <DialogDescription className="sr-only">NightJoker table map and controls.</DialogDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
            {mobile ? <MobileMat /> : <DesktopMat />}

            <div className="grid grid-cols-3 gap-2">
              {mobile ? (
                <>
                  <Gesture title="Tap" caption="Card menu">
                    <TapGlyph />
                  </Gesture>
                  <Gesture title="Hold" caption="Then drag">
                    <HoldGlyph />
                  </Gesture>
                  <Gesture title="HAND" caption="Whole-hand moves">
                    <HandGlyph />
                  </Gesture>
                </>
              ) : (
                <>
                  <Gesture title="Drag" caption="Onto a zone">
                    <DragGlyph />
                  </Gesture>
                  <Gesture title="Click" caption="Card, HAND, deck">
                    <ClickGlyph />
                  </Gesture>
                  <Gesture title="Keys" caption="Select, then type">
                    <KeysGlyph />
                  </Gesture>
                </>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Recipe title="Judge / Research" caption="Shuffle in · draw X">
                <Fan n={4} />
                <Arrow />
                <MiniBack className="w-7 rotate-[-8deg]" />
                <Arrow />
                <Fan n={3} />
              </Recipe>
              <Recipe title="To the bottom" caption="Hand under · draw X">
                <Fan n={4} />
                <Arrow />
                <span className="relative h-10 w-8">
                  <MiniBack className="absolute inset-x-0 bottom-0 w-8" />
                  <MiniBack className="absolute inset-x-0 top-1 w-8 opacity-70" />
                </span>
              </Recipe>
              <Recipe title="Discard N" caption="Enter N · tap cards">
                <Fan n={3} />
                <Arrow />
                <span className="flex size-9 items-center justify-center rounded-full border border-[#FF275E]/50 text-[11px] font-semibold tracking-widest text-[#FF275E]">
                  N
                </span>
              </Recipe>
            </div>

            <div className="flex items-center justify-center gap-6 rounded-[18px] border border-white/10 bg-[#0B1220] px-4 py-4">
              <div className="flex flex-col items-center gap-1.5">
                <GuideCoin face="heads" />
                <span className="text-[10px] font-semibold tracking-[0.22em] text-[#FF275E]">HEADS</span>
              </div>
              <p className="max-w-[10rem] text-center text-[12px] text-[#A6B0C2]">
                Flip Coin. Toss again from the modal.
              </p>
              <div className="flex flex-col items-center gap-1.5">
                <GuideCoin face="tails" />
                <span className="text-[10px] font-semibold tracking-[0.22em] text-[#00E5FF]">TAILS</span>
              </div>
            </div>

            {mobile ? null : (
              <div className="flex flex-wrap justify-center gap-1.5">
                {KEYS.map((row) => (
                  <span
                    key={row.k}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B1220] py-1 pr-2.5 pl-1"
                  >
                    <kbd className="rounded-full bg-[#FF275E]/15 px-2 py-0.5 font-mono text-[10px] text-[#FF275E]">
                      {row.k}
                    </kbd>
                    <span className="text-[11px] text-[#D9E1F0]">{row.v}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DesktopMat() {
  return (
    <div className="overflow-hidden rounded-[22px] ring-1 ring-[#FF275E]/35">
      <div className="relative aspect-[16/9] w-full">
        <Image
          src="/nightjoker/playmat-bg.jpg"
          alt=""
          fill
          sizes="1024px"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-[#080D18]/28" />
        <Slot className="top-[14%] left-[2.5%] h-[18%] w-[12%]" label="Stadium">
          <StadiumMark />
        </Slot>
        <Slot className="top-[34%] left-[2.5%] h-[52%] w-[12%]" label="Prizes">
          <span className="flex -space-x-3">
            <MiniBack className="w-6" />
            <MiniBack className="w-6" />
            <MiniBack className="w-6" />
          </span>
        </Slot>
        <Slot
          className="top-[7%] left-1/2 h-[34%] w-[15%] -translate-x-1/2"
          label="Active"
          accent="magenta"
        >
          <Pokeball />
        </Slot>
        <Slot className="top-[16%] right-[16%] left-[58%] h-[38%]" label="Play Area">
          <span className="px-2 text-center text-[10px] leading-snug text-white/80">Items · Supporters</span>
        </Slot>
        <Slot className="right-[2.4%] bottom-[8%] h-[36%] w-[12%]" label="Deck" accent="cyan">
          <span className="relative h-12 w-8">
            <MiniBack className="absolute top-0 w-8 rotate-[-6deg]" />
            <MiniBack className="absolute top-2 w-8" />
          </span>
        </Slot>
        <Slot className="right-[16%] bottom-[6%] left-[16%] h-[22%]" label="Bench">
          <span className="flex gap-1.5">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="h-8 w-6 rounded-[4px] border border-white/35" />
            ))}
          </span>
        </Slot>
      </div>
      <div className="flex items-end justify-center gap-1 bg-[#080D18] px-3 py-2.5">
        <Fan n={6} />
        <span className="mb-1 ml-2 text-[10px] font-semibold tracking-[0.22em] text-white">HAND</span>
      </div>
    </div>
  );
}

function MobileMat() {
  return (
    <div className="relative overflow-hidden rounded-[18px] ring-1 ring-[#FF275E]/35">
      <Image
        src="/nightjoker/playmat-bg.jpg"
        alt=""
        fill
        sizes="430px"
        className="object-cover object-[68%_58%]"
      />
      <div className="absolute inset-0 bg-[#080D18]/30" />
      <div className="relative grid grid-cols-3 gap-1.5 p-2.5">
        <Slot className="relative h-[72px]" label="Stadium">
          <StadiumMark />
        </Slot>
        <Slot className="relative h-[88px]" label="Active" accent="magenta">
          <Pokeball />
        </Slot>
        <div />
        <Slot className="relative h-[86px]" label="Prizes">
          <span className="grid grid-cols-2 gap-0.5">
            {Array.from({ length: 4 }, (_, i) => (
              <MiniBack key={i} className="w-5" />
            ))}
          </span>
        </Slot>
        <Slot className="relative h-[86px]" label="Play Area">
          <span className="px-1 text-center text-[9px] leading-snug text-white/80">Items · Supporters</span>
        </Slot>
        <Slot className="relative h-[86px]" label="Deck" accent="cyan">
          <MiniBack className="w-7" />
        </Slot>
        <Slot className="relative col-span-3 h-[64px]" label="Bench">
          <span className="flex gap-1">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="h-7 w-5 rounded-[3px] border border-white/35" />
            ))}
          </span>
        </Slot>
        <div className="col-span-3 flex items-end justify-center gap-1 rounded-[12px] border border-[#FF275E]/50 bg-[#080D18]/50 py-2">
          <Fan n={5} />
          <span className="mb-0.5 ml-1 text-[10px] font-semibold tracking-[0.2em] text-white">HAND</span>
        </div>
      </div>
    </div>
  );
}

function Slot({
  className,
  label,
  accent = "plain",
  children,
}: {
  className?: string;
  label: string;
  accent?: "magenta" | "cyan" | "plain";
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "absolute flex flex-col items-center justify-center rounded-[10px] border bg-[#080D18]/42",
        accent === "magenta" && "border-[#FF275E] shadow-[0_0_14px_rgba(255,39,94,0.4)]",
        accent === "cyan" && "border-[#00E5FF]/80 shadow-[0_0_12px_rgba(0,229,255,0.22)]",
        accent === "plain" && "border-white/55",
        className,
      )}
    >
      {children}
      <span className="mt-0.5 text-center text-[8px] font-semibold tracking-[0.16em] text-white uppercase">
        {label}
      </span>
    </div>
  );
}

function MiniBack({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <span
      style={style}
      className={cn(
        "relative inline-block aspect-[245/342] overflow-hidden rounded-[3px] ring-1 ring-[#FF275E]/40",
        className,
      )}
    >
      <Image src="/nightjoker/card-back.jpg" alt="" fill sizes="40px" className="object-cover" />
    </span>
  );
}

function Fan({ n }: { n: number }) {
  const mid = (n - 1) / 2;
  return (
    <span className="relative flex h-10 items-end justify-center">
      {Array.from({ length: n }, (_, i) => (
        <MiniBack
          key={i}
          className="w-6 origin-bottom"
          style={{ transform: `rotate(${(i - mid) * 7}deg)`, marginLeft: i === 0 ? 0 : -10 }}
        />
      ))}
    </span>
  );
}

function GuideCoin({ face }: { face: "heads" | "tails" }) {
  return (
    <span
      className="relative block size-14 overflow-hidden rounded-full p-[5px] shadow-[0_0_0_1px_#3a2808]"
      style={{
        background:
          "conic-gradient(from 90deg,#6d4e12,#f3e0a0 18%,#b8882c 38%,#fff3c4 50%,#b8882c 62%,#f3e0a0 82%,#6d4e12)",
      }}
    >
      {face === "heads" ? (
        <span className="relative block h-full w-full overflow-hidden rounded-full bg-[#08060c]">
          <Image src="/nightjoker/emblem.jpg" alt="" fill sizes="56px" className="object-cover" />
        </span>
      ) : (
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[#08060c]">
          <MoonMark />
        </span>
      )}
    </span>
  );
}

function StadiumMark() {
  return (
    <svg viewBox="0 0 24 16" className="h-4 w-6 text-white/80" aria-hidden>
      <path d="M2 14h20M4 14V8l8-5 8 5v6" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12 3v11" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function Pokeball() {
  return (
    <span className="relative size-7 rounded-full border-[1.5px] border-white/80">
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/80" />
      <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-[#0B1220]" />
    </span>
  );
}

function Gesture({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-white/10 bg-[#0B1220] px-2 py-3">
      <span className="flex h-12 items-center justify-center text-[#FF275E]">{children}</span>
      <span className="text-[11px] font-semibold tracking-[0.14em] text-white uppercase">{title}</span>
      <span className="text-[11px] text-[#A6B0C2]">{caption}</span>
    </div>
  );
}

function Recipe({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[16px] border border-white/10 bg-[#0B1220] px-2 py-3">
      <span className="flex min-h-10 items-center justify-center gap-1">{children}</span>
      <span className="text-center text-[11px] font-semibold text-white">{title}</span>
      <span className="text-center text-[11px] text-[#A6B0C2]">{caption}</span>
    </div>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 18 10" className="h-2.5 w-4 text-white/50" aria-hidden>
      <path d="M0 5h14M11 1l5 4-5 4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function DragGlyph() {
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden>
      <rect x="4" y="10" width="14" height="20" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.6" />
      <rect x="30" y="6" width="14" height="20" rx="2.5" fill="none" stroke="#FF275E" strokeWidth="1.8" />
      <path d="M20 18h8" stroke="#A6B0C2" strokeWidth="1.4" />
      <path d="M25 14l4 4-4 4" fill="none" stroke="#A6B0C2" strokeWidth="1.4" />
    </svg>
  );
}

function ClickGlyph() {
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden>
      <rect x="10" y="4" width="18" height="26" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.6" />
      <path d="M28 22l4 10 3-4 5 2-4-10" fill="none" stroke="#00E5FF" strokeWidth="1.5" />
    </svg>
  );
}

function KeysGlyph() {
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden>
      <rect x="6" y="10" width="12" height="12" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.5" />
      <rect x="20" y="10" width="12" height="12" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.5" />
      <rect x="34" y="10" width="8" height="12" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.5" />
    </svg>
  );
}

function TapGlyph() {
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden>
      <rect x="8" y="4" width="16" height="24" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.6" />
      <circle cx="32" cy="20" r="5" fill="none" stroke="#00E5FF" strokeWidth="1.5" />
      <circle cx="32" cy="20" r="2" fill="#00E5FF" />
    </svg>
  );
}

function HoldGlyph() {
  return (
    <svg viewBox="0 0 48 36" className="h-9 w-12" aria-hidden>
      <rect x="6" y="12" width="14" height="18" rx="2" fill="none" stroke="#FF275E" strokeWidth="1.6" />
      <rect x="28" y="4" width="14" height="18" rx="2" fill="none" stroke="#00E5FF" strokeWidth="1.6" />
      <path d="M22 22c4-6 8-8 14-10" fill="none" stroke="#A6B0C2" strokeWidth="1.4" />
    </svg>
  );
}

function HandGlyph() {
  return (
    <span className="text-[11px] font-semibold tracking-[0.2em] text-[#FF275E]">HAND</span>
  );
}

function MoonMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-7" aria-hidden>
      <circle cx="18" cy="20" r="9" fill="#00E5FF" />
      <circle cx="23" cy="18" r="7" fill="#08060c" />
    </svg>
  );
}
