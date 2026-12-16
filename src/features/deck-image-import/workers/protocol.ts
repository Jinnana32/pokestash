import type { DigitRead } from "../services/digitTemplates";
import type {
  Box,
  CardCandidate,
  DetectedCell,
  DetectedLayout,
  GrayImage,
  IndexRow,
  ManualGrid,
  RecognitionStage,
} from "../types/deckRecognition";
import type { ImageErrorCode } from "../utils/imageValidation";

export type WorkerRequest =
  | { type: "init"; rows: IndexRow[] }
  | { type: "analyze"; runId: number; bitmap: ImageBitmap }
  | { type: "analyze_single"; runId: number; bitmap?: ImageBitmap; cardBox?: Box }
  | { type: "regrid"; runId: number; manual: ManualGrid };

export type WorkerCellResult = {
  cell: DetectedCell;
  candidates: CardCandidate[];
  digit: DigitRead | null;
  /** Binarised badge for Tesseract, only when the digit template read is weak. */
  badgeOcr: GrayImage | null;
  nameStrip: GrayImage | null;
  nameNote: string | null;
};

export type WorkerResponse =
  | { type: "progress"; runId: number; stage: RecognitionStage; done?: number; total?: number }
  | { type: "no_grid"; runId: number; width: number; height: number }
  | {
      type: "result";
      runId: number;
      layout: DetectedLayout;
      cells: WorkerCellResult[];
      notes: string[];
      width: number;
      height: number;
    }
  | { type: "error"; runId: number; code: ImageErrorCode; message: string };
