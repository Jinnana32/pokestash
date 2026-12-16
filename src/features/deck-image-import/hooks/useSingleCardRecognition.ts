"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CardOcr } from "../services/cardOCR";
import type { QuantityRead } from "../services/quantityExtractor";
import type {
  CardCandidate,
  DetectedLayout,
  IndexRow,
  RecognitionStage,
} from "../types/deckRecognition";
import {
  ImageImportError,
  type ImageErrorCode,
} from "../utils/imageValidation";
import { scoreCard } from "../utils/recognitionScoring";
import type { WorkerRequest, WorkerResponse } from "../workers/protocol";
import { useRecognitionIndex } from "./useDeckImageRecognition";

export type SingleCardPhase =
  | "idle"
  | "processing"
  | "review"
  | "error";

export type SingleCardRecognition = {
  phase: SingleCardPhase;
  previewUrl: string | null;
  imageSize: { width: number; height: number } | null;
  layout: DetectedLayout | null;
  candidates: CardCandidate[];
  bestMatchId: string | null;
  status: ReturnType<typeof scoreCard>["status"];
  notes: string[];
  stage: RecognitionStage | null;
  done: number;
  total: number;
  error: { code: ImageErrorCode; message: string } | null;
};

const INITIAL: SingleCardRecognition = {
  phase: "idle",
  previewUrl: null,
  imageSize: null,
  layout: null,
  candidates: [],
  bestMatchId: null,
  status: "unmatched",
  notes: [],
  stage: null,
  done: 0,
  total: 0,
  error: null,
};

const COLLECTION_QUANTITY: QuantityRead = {
  quantity: 1,
  confidence: 100,
  raw: "1",
  source: null,
  problem: null,
};

export function useSingleCardRecognition(enabled: boolean) {
  const index = useRecognitionIndex(enabled);
  const rows = index.data?.rows;
  const supertypes = useMemo(
    () => new Map((rows ?? []).map((r) => [r[0], r[4]])),
    [rows],
  );

  const [state, setState] = useState<SingleCardRecognition>(INITIAL);
  const workerRef = useRef<Worker | null>(null);
  const ocrRef = useRef<CardOcr | null>(null);
  const runRef = useRef(0);
  const previewRef = useRef<string | null>(null);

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
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [stopWork],
  );

  const fail = useCallback((error: unknown) => {
    const err =
      error instanceof ImageImportError
        ? { code: error.code, message: error.message }
        : {
            code: "processing_failed" as const,
            message:
              error instanceof Error ? error.message : "Recognition failed",
          };
    setState((s) => ({
      ...s,
      phase: s.previewUrl ? "error" : "idle",
      error: err,
    }));
  }, []);

  const finish = useCallback(
    async (runId: number, message: Extract<WorkerResponse, { type: "result" }>) => {
      const cell = message.cells[0];
      if (!cell) {
        fail(new ImageImportError("processing_failed", "No card region found."));
        return;
      }

      setState((s) => ({
        ...s,
        stage: "reading",
        done: 0,
        total: cell.nameStrip ? 1 : 0,
      }));

      const notes = [...message.notes];
      let ocrName: string | null = null;
      let ocrConfidence: number | null = null;

      if (cell.nameStrip) {
        try {
          ocrRef.current ??= new CardOcr();
          const read = await ocrRef.current.readName(cell.nameStrip);
          ocrName = read.text;
          ocrConfidence = read.confidence;
        } catch {
          notes.push("Could not read the card name from the photo.");
        }
      }

      if (runRef.current !== runId) return;

      const scored = scoreCard({
        candidates: cell.candidates,
        ocrName,
        ocrConfidence,
        quantity: COLLECTION_QUANTITY,
        supertypeOf: (id) => supertypes.get(id) ?? null,
      });

      setState((s) => ({
        ...s,
        phase: "review",
        stage: "done",
        layout: message.layout,
        candidates: cell.candidates,
        bestMatchId: scored.match?.cardId ?? cell.candidates[0]?.cardId ?? null,
        status: scored.status === "quantity_review" ? "needs_review" : scored.status,
        notes,
        imageSize: { width: message.width, height: message.height },
        error: null,
      }));
    },
    [fail, supertypes],
  );

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    if (!rows?.length) {
      throw new ImageImportError(
        "index_unavailable",
        "The card recognition index isn't loaded yet.",
      );
    }
    const worker = new Worker(
      new URL("../workers/recognition.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const runId = runRef.current;
      if (message.runId !== runId) return;
      if (message.type === "progress") {
        setState((s) => ({
          ...s,
          stage: message.stage,
          done: message.done ?? 0,
          total: message.total ?? 0,
        }));
      } else if (message.type === "result") {
        void finish(runId, message);
      } else if (message.type === "error") {
        fail(new ImageImportError(message.code, message.message));
      }
    };
    worker.onerror = () =>
      fail(new ImageImportError("processing_failed", "The recognition worker crashed."));
    worker.postMessage({ type: "init", rows } satisfies WorkerRequest);
    workerRef.current = worker;
    return worker;
  }, [rows, finish, fail]);

  const recognizeBitmap = useCallback(
    async (bitmap: ImageBitmap, previewUrl: string) => {
      try {
        stopWork();
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        previewRef.current = previewUrl;

        const worker = ensureWorker();
        const runId = ++runRef.current;
        setState({
          ...INITIAL,
          phase: "processing",
          stage: "preparing",
          previewUrl,
          imageSize: { width: bitmap.width, height: bitmap.height },
        });
        worker.postMessage(
          { type: "analyze_single", runId, bitmap } satisfies WorkerRequest,
          [bitmap],
        );
      } catch (error) {
        fail(error);
      }
    },
    [ensureWorker, fail, stopWork],
  );

  const cancel = useCallback(() => {
    stopWork();
    setState((s) =>
      s.previewUrl
        ? {
            ...s,
            phase: "idle",
            stage: null,
            done: 0,
            total: 0,
            layout: null,
            candidates: [],
            bestMatchId: null,
            notes: [],
            error: null,
          }
        : INITIAL,
    );
  }, [stopWork]);

  const reset = useCallback(() => {
    stopWork();
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setState(INITIAL);
  }, [stopWork]);

  return {
    index,
    state,
    recognizeBitmap,
    cancel,
    reset,
  };
}

export type { IndexRow };