"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const MOBILE_MAX_WIDTH = 767;

const DesktopBoard = dynamic(
  () => import("./playtest-board").then((mod) => mod.PlaytestBoard),
  {
    ssr: false,
    loading: () => <PlaytestLoading />,
  },
);

const MobileBoard = dynamic(
  () => import("./playtest-board-mobile").then((mod) => mod.PlaytestBoardMobile),
  {
    ssr: false,
    loading: () => <PlaytestLoading />,
  },
);

function PlaytestLoading() {
  return (
    <div className="flex h-full items-center justify-center gap-2 bg-[#080D18] text-[#A6B0C2]">
      <Loader2 className="size-4 animate-spin" />
      Opening NightJoker…
    </div>
  );
}

export function PlaytestScreen({ deckId }: { deckId: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const update = () => {
      const width = root.clientWidth || window.innerWidth;
      setMobile(width <= MOBILE_MAX_WIDTH);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    const media = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
    media.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div ref={rootRef} className="h-full min-h-0">
      {mobile == null ? (
        <PlaytestLoading />
      ) : mobile ? (
        <MobileBoard deckId={deckId} />
      ) : (
        <DesktopBoard deckId={deckId} />
      )}
    </div>
  );
}
