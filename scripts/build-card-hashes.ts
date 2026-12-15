/**
 * Builds the perceptual-hash index used by deck image import.
 *
 * Usage: npm run sync:card-hashes [-- --limit 50] [-- --force]
 *
 * - Enumerates Standard-legal cards from TCGdex (plus basic energy, which TCGdex marks legal).
 * - Makes sure each card exists in pokestash_cards via the existing ensureCardInDb.
 * - Downloads each reference image once and hashes it with the same code the browser uses.
 * - Upserts pokestash_card_hashes when the table exists, and always writes
 *   data/card-hash-index.json, which the index route falls back to.
 * - Incremental: cards whose image URL and hash version are unchanged are skipped.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import sharp from "sharp";

import { HASH_VERSION, computeCardHashes } from "../src/features/deck-image-import/services/imageHasher";
import type { CardHashes } from "../src/features/deck-image-import/types/deckRecognition";
import { ensureCardInDb } from "../src/lib/cards/ensure";
import { tables } from "../src/lib/db/tables";
import { limitlessImageUrls } from "../src/lib/limitless/set-codes";
import { createAdminClient } from "../src/lib/supabase/admin";

const SNAPSHOT_PATH = join(process.cwd(), "data/card-hash-index.json");

type Brief = { id: string; localId: string; name: string; image?: string };

export type SnapshotCard = {
  cardId: string;
  name: string;
  setId: string;
  number: string;
  supertype: string;
  imageSmall: string | null;
  imageUrl: string;
  hashVersion: number;
} & CardHashes;

type Snapshot = { hashVersion: number; generatedAt: string; cards: SnapshotCard[] };

const args = process.argv.slice(2);
const limitArg = args.indexOf("--limit");
const LIMIT = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;
const FORCE = args.includes("--force");
const CONCURRENCY = 12;

async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

async function fetchWithRetry(url: string, tries = 3): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      if (res.status === 404) throw new Error(`404 ${url}`);
      lastError = new Error(`${res.status} ${url}`);
    } catch (error) {
      lastError = error;
      if (String(error).includes("404")) break;
    }
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw lastError;
}

function readSnapshot(): Snapshot | null {
  try {
    return JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as Snapshot;
  } catch {
    return null;
  }
}

function imageUrlFor(brief: Brief, setId: string, number: string): string | null {
  if (brief.image) return `${brief.image}/low.webp`;
  return limitlessImageUrls(setId, number)?.small ?? null;
}

async function hashImage(url: string): Promise<CardHashes> {
  const res = await fetchWithRetry(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return computeCardHashes({ data: new Uint8Array(data), width: info.width, height: info.height });
}

async function main() {
  const admin = createAdminClient();

  console.log("Listing Standard-legal cards from TCGdex…");
  const listRes = await fetchWithRetry(
    "https://api.tcgdex.net/v2/en/cards?legal.standard=true&pagination:itemsPerPage=20000",
  );
  const briefs = ((await listRes.json()) as Brief[]).slice(0, LIMIT);
  console.log(`  ${briefs.length} cards`);

  const existing = new Map<
    string,
    { name: string; set_id: string; number: string; supertype: string; image_small: string | null }
  >();
  for (let i = 0; i < briefs.length; i += 300) {
    const ids = briefs.slice(i, i + 300).map((b) => b.id);
    const { data, error } = await admin
      .from(tables.cards)
      .select("id, name, set_id, number, supertype, image_small")
      .in("id", ids);
    if (error) throw new Error(`Card lookup failed: ${error.message}`);
    for (const row of data ?? []) existing.set(row.id, row);
  }
  const missing = briefs.filter((b) => !existing.has(b.id));
  console.log(`  ${existing.size} already in pokestash_cards, ${missing.length} to add`);

  let added = 0;
  await pool(missing, CONCURRENCY, async (brief) => {
    try {
      const card = await ensureCardInDb(brief.id);
      existing.set(brief.id, {
        name: card.name,
        set_id: card.set_id,
        number: card.number,
        supertype: card.supertype,
        image_small: card.image_small,
      });
    } catch (error) {
      console.warn(`  skip ${brief.id}: ${(error as Error).message}`);
    }
    if (++added % 200 === 0) console.log(`  added ${added}/${missing.length}`);
  });

  const { error: tableError } = await admin.from(tables.cardHashes).select("card_id").limit(1);
  const tableReady = !tableError;
  if (!tableReady) {
    console.warn(
      `pokestash_card_hashes isn't available (${tableError.message}). Run npm run db:migrate; writing the snapshot only.`,
    );
  }

  const previous = new Map<string, SnapshotCard>();
  for (const card of readSnapshot()?.cards ?? []) previous.set(card.cardId, card);
  if (tableReady) {
    for (let from = 0; ; from += 1000) {
      const { data } = await admin
        .from(tables.cardHashes)
        .select("card_id, image_url, hash_version")
        .range(from, from + 999);
      if (!data?.length) break;
      for (const row of data) {
        const prev = previous.get(row.card_id);
        if (prev && (prev.imageUrl !== row.image_url || prev.hashVersion !== row.hash_version)) {
          previous.delete(row.card_id);
        }
      }
      if (data.length < 1000) break;
    }
  }

  const work = briefs.flatMap((brief) => {
    const row = existing.get(brief.id);
    if (!row) return [];
    const imageUrl = imageUrlFor(brief, row.set_id, row.number);
    if (!imageUrl) return [];
    return [{ brief, row, imageUrl }];
  });
  console.log(`Hashing ${work.length} images (${briefs.length - work.length} have no image)…`);

  let done = 0;
  let skipped = 0;
  let failed = 0;
  const results = await pool(work, CONCURRENCY, async ({ brief, row, imageUrl }): Promise<SnapshotCard | null> => {
    const prev = previous.get(brief.id);
    const base = {
      cardId: brief.id,
      name: row.name,
      setId: row.set_id,
      number: row.number,
      supertype: row.supertype,
      imageSmall: row.image_small ?? imageUrl,
      imageUrl,
      hashVersion: HASH_VERSION,
    };
    if (!FORCE && prev && prev.imageUrl === imageUrl && prev.hashVersion === HASH_VERSION) {
      skipped++;
      return { ...prev, ...base };
    }
    try {
      const hashes = await hashImage(imageUrl);
      return { ...base, ...hashes };
    } catch (error) {
      failed++;
      console.warn(`  hash failed ${brief.id}: ${(error as Error).message}`);
      return null;
    } finally {
      if (++done % 250 === 0) console.log(`  ${done}/${work.length}`);
    }
  });

  const cards = results.filter((c): c is SnapshotCard => c !== null);
  mkdirSync(dirname(SNAPSHOT_PATH), { recursive: true });
  const snapshot: Snapshot = { hashVersion: HASH_VERSION, generatedAt: new Date().toISOString(), cards };
  writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot));
  console.log(`Wrote ${cards.length} cards to ${SNAPSHOT_PATH} (${skipped} unchanged, ${failed} failed)`);

  if (tableReady) {
    const rows = cards.map((c) => ({
      card_id: c.cardId,
      image_url: c.imageUrl,
      card_dhash: c.cardDhash,
      art_phash: c.artPhash,
      art_dhash: c.artDhash,
      art_color: c.artColor,
      art_layout: c.artLayout,
      hash_version: c.hashVersion,
      computed_at: new Date().toISOString(),
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await admin.from(tables.cardHashes).upsert(rows.slice(i, i + 500), {
        onConflict: "card_id",
      });
      if (error) throw new Error(`Hash upsert failed: ${error.message}`);
    }
    console.log(`Upserted ${rows.length} rows into pokestash_card_hashes`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
