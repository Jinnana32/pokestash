/** RGBA pixels, row-major, 4 bytes per pixel (same layout as ImageData). */
export type RgbaImage = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

/** Single-channel pixels, row-major. */
export type GrayImage = {
  data: Uint8Array | Float32Array;
  width: number;
  height: number;
};

export type Box = { x: number; y: number; w: number; h: number };

/** A box expressed as fractions (0–1) of a parent box. */
export type RelativeBox = Box;

export type CardHashes = {
  cardDhash: string;
  artPhash: string;
  artDhash: string;
  artColor: [number, number, number];
  /** 4x4 grid of average RGB over the artwork, 48 bytes as hex. */
  artLayout: string;
};

/** One reference card in the recognition index. */
export type IndexCard = {
  cardId: string;
  name: string;
  setId: string;
  number: string;
  supertype: string;
  imageSmall: string | null;
} & CardHashes;

/** Wire format of GET /api/cards/recognition-index. */
export type IndexRow = [
  cardId: string,
  name: string,
  setId: string,
  number: string,
  supertype: string,
  imageSmall: string | null,
  cardDhash: string,
  artPhash: string,
  artDhash: string,
  r: number,
  g: number,
  b: number,
  artLayout: string,
];

export type RecognitionIndexResponse = {
  version: string;
  hashVersion: number;
  rows: IndexRow[];
};

export type DetectedCell = {
  index: number;
  row: number;
  col: number;
  /** Card bounds in processing-image coordinates. */
  cardBox: Box;
  /** Quantity badge bounds in processing-image coordinates, if one was found. */
  badgeBox: Box | null;
  /** Card bounds in original uploaded-image coordinates. */
  sourceBox: Box;
  /** True when the badge was inferred from grid regularity instead of found as a clean blob. */
  inferred: boolean;
};

export type DetectedLayout = {
  strategy: string;
  rows: number;
  cols: number;
  cells: DetectedCell[];
  /** Bounds of the whole grid in original-image coordinates. */
  gridBox: Box;
  /** Notes on how the layout was found, shown in the review UI. */
  notes: string[];
};

export type ManualGrid = {
  /** Grid bounds in original-image coordinates. */
  box: Box;
  rows: number;
  cols: number;
  /** Number of cards in the last row; defaults to `cols`. */
  lastRowCount?: number;
};

/** Layout found in processing-image coordinates, before mapping back to the source image. */
export type RawLayout = {
  rows: number;
  cols: number;
  cells: Omit<DetectedCell, "sourceBox">[];
  notes: string[];
};

export interface RecognitionStrategy {
  id: string;
  label: string;
  detect(image: RgbaImage): RawLayout | null;
}

export type CardCandidate = {
  cardId: string;
  name: string;
  /** Combined visual distance, 0 (identical) to 1. */
  distance: number;
  /** Hamming distance of the artwork pHash, 0–64. */
  phashDistance: number;
  orbInliers?: number;
};

export type RecognitionStatus = "matched" | "needs_review" | "unmatched" | "quantity_review";

/** The evidence behind a match, so the UI never shows invented percentages. */
export type MatchEvidence = {
  bestDistance: number | null;
  /** Distance gap to the best candidate with a different name. */
  gapToNextName: number | null;
  phashDistance: number | null;
  orbInliers: number | null;
  ocrAgrees: boolean | null;
  reasons: string[];
};

export type RecognizedCard = {
  cell: DetectedCell;
  ocrName: string | null;
  ocrConfidence: number | null;
  ocrNote: string | null;
  candidates: CardCandidate[];
  match: { cardId: string; name: string } | null;
  /** 1 - best distance, from the visual comparison only. */
  imageSimilarity: number | null;
  /** Overall confidence level derived from the evidence. */
  confidence: "high" | "medium" | "low" | "none";
  evidence: MatchEvidence;
  quantity: number | null;
  quantityConfidence: number | null;
  quantityRaw: string | null;
  quantityProblem: string | null;
  status: RecognitionStatus;
};

/** Messages from the recognition worker. */
export type WorkerProgress = {
  type: "progress";
  stage: RecognitionStage;
  done?: number;
  total?: number;
};

export type RecognitionStage =
  | "preparing"
  | "detecting"
  | "matching"
  | "verifying"
  | "reading"
  | "done";

export type CellAnalysis = {
  cell: DetectedCell;
  candidates: CardCandidate[];
  /** Binarised badge crop (white digits on black), for OCR. */
  badge: GrayImage | null;
  /** Upscaled name strip, only when the card crop is large enough for OCR. */
  nameStrip: GrayImage | null;
  nameNote: string | null;
};
