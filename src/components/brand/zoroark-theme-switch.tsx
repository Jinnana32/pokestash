"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

import { cn } from "@/lib/utils";

const PILL =
  "inline-flex h-9 items-center gap-0.5 rounded-full border border-border/80 bg-muted/60 p-0.5";

const MODES = [
  {
    theme: "light" as const,
    src: "/theme/zoroark-hisui.png",
    label: "Light mode, Hisuian Zoroark",
  },
  {
    theme: "dark" as const,
    src: "/theme/zoroark.png",
    label: "Dark mode, Zoroark",
  },
];

export function ZoroarkThemeSwitch({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className={cn(PILL, "w-[4.5rem]", className)} aria-hidden />;
  }

  return (
    <div className={cn(PILL, className)} role="group" aria-label="Theme">
      {MODES.map((mode) => {
        const isActive = resolvedTheme === mode.theme;
        return (
          <button
            key={mode.theme}
            type="button"
            onClick={() => setTheme(mode.theme)}
            aria-label={mode.label}
            aria-pressed={isActive}
            className={cn(
              "relative flex size-8 items-center justify-center rounded-full transition duration-200",
              isActive
                ? "scale-110 shadow-[0_2px_8px_-2px_rgba(23,27,43,0.35)] ring-2 ring-accent"
                : "opacity-45 hover:opacity-90",
            )}
          >
            <img
              src={mode.src}
              alt=""
              width={32}
              height={32}
              className="size-7 rounded-full object-contain object-center [image-rendering:auto]"
              draggable={false}
            />
          </button>
        );
      })}
    </div>
  );
}
