"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { CardOcr } from "../services/cardOCR";
import { parseQuantity, quantityFromDigit, type QuantityRead } from "../services/quantityExtractor";
import type {
  DetectedLayout,
  IndexRow,
  ManualGrid,
  RecognitionIndexResponse,
  RecognitionStage,
  RecognizedCard,
} from "../types/deckRecognition";
import {
  ImageImportError,
  decodeImageFile,
  validateImageFile,
  type ImageErrorCode,
} from "../utils/imageValidation";
import { scoreCard } from "../utils/recognitionScoring";
import type { WorkerCellResult, WorkerRequest, WorkerResponse } from "../workers/protocol";

export function useRecognitionIndex(enabled: boolean) {
  return useQuery({
    queryKey: ["cards", "recognition-index"],
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const res = await fetch("/api/cards/recognition-index");
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Couldn't load the card recognition index");
      return body.data as RecognitionIndexResponse;
    },
  });
}

export type RecognitionPhase = "idle" | "ready" | "processing" | "no_grid" | "review" | "error";

export type RecognitionState = {
  phase: RecognitionPhase;
  file: File | null;
  previewUrl: string | null;
  imageSize: { width: number; height: number } | null;
  stage: RecognitionStage | null;
  done: number;
  total: number;
  layout: DetectedLayout | null;
  cards: RecognizedCard[];
  notes: string[];
  error: { code: ImageErrorCode; message: string } | null;
};

const INITIAL: RecognitionState = {
  phase: "idle",
  file: null,
  previewUrl: null,
  imageSize: null,
  stage: null,
  done: 0,
  total: 0,
  layout: null,
  cards: [],
  notes: [],
  error: null,
};

function bestQuantity(digit: QuantityRead, ocr: QuantityRead | null): QuantityRead {
  if (!digit.problem && digit.quantity !== null) return digit;
  if (ocr && !ocr.problem && ocr.quantity !== null) return ocr;
  if (digit.quantity !== null) return digit;
  return ocr ?? digit;
}

/**
 * Drives one image import: validation, the recognition worker, local OCR
 * fallbacks and evidence scoring. Nothing is uploaded; cancelling terminates
 * both the worker and Tesseract.
 */
export function useDeckImageRecognition(rows: IndexRow[] | undefined) {
  const [state, setState] = useState<RecognitionState>(INITIAL);
  const workerRef = useRef<Worker | null>(null);
  const ocrRef = useRef<CardOcr | null>(null);
  const runRef = useRef(0);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const previewRef = useRef<string | null>(null);

  const supertypes = useMemo(() => new Map((rows ?? []).map((r) => [r[0], r[4]])), [rows]);

  const stopWork = useCallback(() => {
    runRef.current++;
    workerRef.current?.terminate();
    workerRef.current = null;
    const ocr = ocrRef.current;
    ocrRef.current = null;
    void ocr?.terminate();
  }, []);

  useEffect(
    () => () => {
      stopWork();
      bitmapRef.current?.close();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [stopWork],
  );

  const fail = useCallback((error: unknown) => {
    const err =
      error instanceof ImageImportError
        ? { code: error.code, message: error.message }
        : { code: "processing_failed" as const, message: error instanceof Error ? error.message : "Recognition failed" };
    setState((s) => ({ ...s, phase: s.file ? "error" : "idle", error: err }));
  }, []);

  const finish = useCallback(
    async (runId: number, message: Extract<WorkerResponse, { type: "result" }>) => {
      setState((s) => ({ ...s, stage: "reading", done: 0, total: message.cells.length }));
      const notes = [...message.notes];
      const needsOcr = message.cells.some((c) => c.badgeOcr || c.nameStrip);
      const ocrReads = new Map<number, { badge?: QuantityRead; name?: { text: string; confidence: number } }>();

      if (needsOcr) {
        try {
          ocrRef.current ??= new CardOcr();
          let done = 0;
          for (const cell of message.cells) {
            if (runRef.current !== runId) return;
            const entry: { badge?: QuantityRead; name?: { text: string; confidence: number } } = {};
            if (cell.badgeOcr) {
              const read = await ocrRef.current.readDigits(cell.badgeOcr);
              entry.badge = parseQuantity(read.text, read.confidence);
            }
            if (cell.nameStrip) entry.name = await ocrRef.current.readName(cell.nameStrip);
            ocrReads.set(cell.cell.index, entry);
            setState((s) => ({ ...s, done: ++done }));
          }
        } catch {
          notes.push("Text recognition (OCR) couldn't run, so names and blurry quantities need checking.");
        }
      }
      if (runRef.current !== runId) return;

      const cards = message.cells.map((c: WorkerCellResult): RecognizedCard => {
        const extra = ocrReads.get(c.cell.index);
        const quantity = bestQuantity(quantityFromDigit(c.digit), extra?.badge ?? null);
        const scored = scoreCard({
          candidates: c.candidates,
          ocrName: extra?.name?.text || null,
          ocrConfidence: extra?.name?.confidence ?? null,
          quantity,
          supertypeOf: (id) => supertypes.get(id) ?? null,
        });
        return {
          cell: c.cell,
          ocrName: extra?.name?.text || null,
          ocrConfidence: extra?.name?.confidence ?? null,
          ocrNote: c.nameNote,
          candidates: c.candidates,
          ...scored,
        };
      });

      setState((s) => ({
        ...s,
        phase: "review",
        stage: "done",
        layout: message.layout,
        cards,
        notes,
        imageSize: { width: message.width, height: message.height },
      }));
    },
    [supertypes],
  );

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    if (!rows?.length) throw new ImageImportError("index_unavailable", "The card recognition index isn't loaded yet.");
    const worker = new Worker(new URL("../workers/recognition.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const runId = runRef.current;
      if (message.runId !== runId) return;
      if (message.type === "progress") {
        setState((s) => ({ ...s, stage: message.stage, done: message.done ?? 0, total: message.total ?? 0 }));
      } else if (message.type === "no_grid") {
        setState((s) => ({
          ...s,
          phase: "no_grid",
          stage: null,
          imageSize: { width: message.width, height: message.height },
        }));
      } else if (message.type === "result") {
        void finish(runId, message);
      } else if (message.type === "error") {
        fail(new ImageImportError(message.code, message.message));
      }
    };
    worker.onerror = () => fail(new ImageImportError("processing_failed", "The recognition worker crashed."));
    worker.postMessage({ type: "init", rows } satisfies WorkerRequest);
    workerRef.current = worker;
    return worker;
  }, [rows, finish, fail]);

  const selectFile = useCallback(
    async (file: File) => {
      stopWork();
      bitmapRef.current?.close();
      bitmapRef.current = null;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      try {
        await validateImageFile(file);
        const bitmap = await decodeImageFile(file);
        bitmapRef.current = bitmap;
        const previewUrl = URL.createObjectURL(file);
        previewRef.current = previewUrl;
        setState({
          ...INITIAL,
          phase: "ready",
          file,
          previewUrl,
          imageSize: { width: bitmap.width, height: bitmap.height },
        });
      } catch (error) {
        setState({ ...INITIAL });
        fail(error);
      }
    },
    [fail, stopWork],
  );

  const start = useCallback(async () => {
    const file = state.file;
    if (!file) return;
    try {
      const bitmap = bitmapRef.current ?? (await decodeImageFile(file));
      bitmapRef.current = null;
      const worker = ensureWorker();
      const runId = ++runRef.current;
      setState((s) => ({ ...s, phase: "processing", stage: "preparing", error: null, done: 0, total: 0 }));
      worker.postMessage({ type: "analyze", runId, bitmap } satisfies WorkerRequest, [bitmap]);
    } catch (error) {
      fail(error);
    }
  }, [state.file, ensureWorker, fail]);

  const regrid = useCallback(
    (manual: ManualGrid) => {
      const worker = workerRef.current;
      if (!worker) {
        fail(new ImageImportError("processing_failed", "Start recognition again to set the grid."));
        return;
      }
      const runId = ++runRef.current;
      setState((s) => ({ ...s, phase: "processing", stage: "detecting", error: null }));
      worker.postMessage({ type: "regrid", runId, manual } satisfies WorkerRequest);
    },
    [fail],
  );

  const cancel = useCallback(() => {
    stopWork();
    setState((s) => ({ ...s, phase: s.file ? "ready" : "idle", stage: null, done: 0, total: 0 }));
  }, [stopWork]);

  const remove = useCallback(() => {
    stopWork();
    bitmapRef.current?.close();
    bitmapRef.current = null;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setState(INITIAL);
  }, [stopWork]);

  return { state, selectFile, start, regrid, cancel, remove };
}
