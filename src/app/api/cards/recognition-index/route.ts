import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { NextResponse } from "next/server";

import { HASH_VERSION } from "@/features/deck-image-import/services/imageHasher";
import type {
  IndexRow,
  RecognitionIndexResponse,
} from "@/features/deck-image-import/types/deckRecognition";
import { tables } from "@/lib/db/tables";
import { createClient } from "@/lib/supabase/server";

const SNAPSHOT_PATH = join(process.cwd(), "data/card-hash-index.json");
const MEMORY_TTL = 10 * 60 * 1000;
const PAGE = 1000;

type TableRow = {
  card_id: string;
  card_dhash: string;
  art_phash: string;
  art_dhash: string;
  art_color: number[];
  art_layout: string;
  hash_version: number;
  computed_at: string;
  cards: {
    name: string;
    set_id: string;
    number: string;
    supertype: string;
    image_small: string | null;
  } | null;
};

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

let memo: { at: number; body: RecognitionIndexResponse } | null = null;

async function fromTable(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<RecognitionIndexResponse | null> {
  const rows: IndexRow[] = [];
  let latest = "";
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(tables.cardHashes)
      .select(
        "card_id, card_dhash, art_phash, art_dhash, art_color, art_layout, hash_version, computed_at, cards:card_id(name, set_id, number, supertype, image_small)",
      )
      .eq("hash_version", HASH_VERSION)
      .order("card_id")
      .range(from, from + PAGE - 1);
    if (error) return null;
    for (const row of (data ?? []) as unknown as TableRow[]) {
      if (!row.cards) continue;
      if (row.computed_at > latest) latest = row.computed_at;
      rows.push([
        row.card_id,
        row.cards.name,
        row.cards.set_id,
        row.cards.number,
        row.cards.supertype,
        row.cards.image_small,
        row.card_dhash,
        row.art_phash,
        row.art_dhash,
        row.art_color[0] ?? 0,
        row.art_color[1] ?? 0,
        row.art_color[2] ?? 0,
        row.art_layout,
      ]);
    }
    if (!data || data.length < PAGE) break;
  }
  if (!rows.length) return null;
  return { version: `db-${latest}-${rows.length}`, hashVersion: HASH_VERSION, rows };
}

async function fromSnapshot(): Promise<RecognitionIndexResponse | null> {
  try {
    const snapshot = JSON.parse(await readFile(SNAPSHOT_PATH, "utf8")) as {
      generatedAt: string;
      cards: SnapshotCard[];
    };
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
    if (!rows.length) return null;
    return {
      version: `snapshot-${snapshot.generatedAt}-${rows.length}`,
      hashVersion: HASH_VERSION,
      rows,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!memo || Date.now() - memo.at > MEMORY_TTL) {
    const body = (await fromTable(supabase)) ?? (await fromSnapshot());
    if (!body) {
      return NextResponse.json(
        {
          error:
            "The card recognition index hasn't been built yet. Run npm run sync:card-hashes.",
        },
        { status: 503 },
      );
    }
    memo = { at: Date.now(), body };
  }

  const etag = `"${memo.body.version}"`;
  const headers = { ETag: etag, "Cache-Control": "private, max-age=3600" };
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }
  return NextResponse.json({ data: memo.body }, { headers });
}
