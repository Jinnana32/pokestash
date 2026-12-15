"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { detectSource, SUPPORTED_SOURCES } from "@/lib/decks/detect-source";

const MIN_TEXT_LINES = 5;

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest("input, textarea, select, [contenteditable='true']") !== null;
}

function hasOpenOverlay() {
  return document.querySelector("[role='dialog'], [role='alertdialog']") !== null;
}

/**
 * Listens for ⌘V / Ctrl+V anywhere on the page (outside inputs and dialogs) and
 * hands supported decklist links or exports to `onImport`.
 */
export function usePasteImport(onImport: (input: string) => void, enabled = true) {
  const onImportRef = useRef(onImport);
  useEffect(() => {
    onImportRef.current = onImport;
  }, [onImport]);

  useEffect(() => {
    if (!enabled) return;
    function handlePaste(event: ClipboardEvent) {
      if (isEditableTarget(event.target) || isEditableTarget(document.activeElement) || hasOpenOverlay()) {
        return;
      }
      const text = event.clipboardData?.getData("text")?.trim();
      if (!text) return;
      const source = detectSource(text);
      switch (source.kind) {
        case "limitless-list":
        case "play-limitless":
          event.preventDefault();
          onImportRef.current(text);
          return;
        case "text":
          if (source.lines < MIN_TEXT_LINES) return;
          event.preventDefault();
          onImportRef.current(text);
          return;
        case "unsupported-url":
          event.preventDefault();
          toast.warning("That link isn't supported yet", {
            description: `Supported: ${SUPPORTED_SOURCES.join(", ")}.`,
          });
          return;
        default:
          return;
      }
    }
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [enabled]);
}

function subscribeNoop() {
  return () => {};
}

/** "⌘V" on Apple platforms, "Ctrl+V" elsewhere; null during SSR. */
export function usePasteShortcutLabel() {
  return useSyncExternalStore(
    subscribeNoop,
    () => (/Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V"),
    () => null,
  );
}
