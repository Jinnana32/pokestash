import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

import { HASH_VERSION } from "../../src/features/deck-image-import/services/imageHasher";
import type { IndexRow, RgbaImage } from "../../src/features/deck-image-import/types/deckRecognition";

export const POSTER_PATH = join(process.cwd(), "tests/fixtures/tournament-poster.jpg");

/** Badge quantities on the reference poster, row by row (60 cards). */
export const POSTER_QUANTITIES = [4, 3, 4, 3, 2, 1, 3, 2, 1, 1, 1, 4, 4, 3, 1, 4, 4, 3, 2, 3, 4, 2, 1];

export const SNAPSHOT_PATH = join(process.cwd(), "data/card-hash-index.json");

type SnapshotCard = {
  cardId: string;
  name: string;
  setId: string;
  number: string;
  supertype: string;
  imageSmall: string | null;
  cardDhash: string;
  artPhash: string;
  artDhash: string;
  artColor: [number, number, number];
  artLayout: string;
  hashVersion: number;
};

/** Index rows from the committed snapshot, or null when it hasn't been built. */
export function loadIndexRows(): IndexRow[] | null {
  if (!existsSync(SNAPSHOT_PATH)) return null;
  const snapshot = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as { cards: SnapshotCard[] };
  const rows = snapshot.cards
    .filter((c) => c.hashVersion === HASH_VERSION)
    .map<IndexRow>((c) => [
      c.cardId,
      c.name,
      c.setId,
      c.number,
      c.supertype,
      c.imageSmall,
      c.cardDhash,
      c.artPhash,
      c.artDhash,
      c.artColor[0],
      c.artColor[1],
      c.artColor[2],
      c.artLayout,
    ]);
  return rows.length > 1000 ? rows : null;
}

export async function loadRgba(input: string | Buffer): Promise<RgbaImage> {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
}

export async function encodeJpeg(img: RgbaImage, quality: number, width?: number): Promise<Buffer> {
  let pipeline = sharp(Buffer.from(img.data), {
    raw: { width: img.width, height: img.height, channels: 4 },
  });
  if (width) pipeline = pipeline.resize({ width });
  return pipeline.jpeg({ quality }).toBuffer();
}
