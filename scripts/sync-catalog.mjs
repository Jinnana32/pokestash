/**
 * Offline catalog sync using the service role.
 * Usage: node --env-file=.env.local scripts/sync-catalog.mjs
 * Or: npm run sync:catalog
 */
import { createClient } from "@supabase/supabase-js";

const baseUrl =
  process.env.RARITYDB_BASE_URL?.replace(/\/$/, "") ||
  "https://api.pokemontcg.io/v2";
const apiKey = process.env.RARITYDB_API_KEY;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function fetchAll(path) {
  const headers = { Accept: "application/json" };
  if (apiKey) headers["X-Api-Key"] = apiKey;

  const all = [];
  let page = 1;
  for (;;) {
    const url = new URL(`${baseUrl}${path}`);
    url.searchParams.set("page", String(page));
    url.searchParams.set("pageSize", "250");
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`${path} page ${page}: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    all.push(...json.data);
    console.log(`${path} page ${page}: +${json.data.length} (total ${all.length}/${json.totalCount})`);
    if (all.length >= json.totalCount || json.data.length === 0) break;
    page += 1;
  }
  return all;
}

function chunk(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const sets = await fetchAll("/sets");
const setRows = sets.map((set) => ({
  id: set.id,
  name: set.name,
  series: set.series ?? null,
  release_date: set.releaseDate ? set.releaseDate.replace(/\//g, "-") : null,
  legalities: set.legalities ?? null,
  symbol_url: set.images?.symbol ?? null,
  logo_url: set.images?.logo ?? null,
  printed_total: set.printedTotal ?? null,
  total: set.total ?? null,
  ptcgo_code: set.ptcgoCode ?? null,
  updated_at: new Date().toISOString(),
}));

for (const batch of chunk(setRows, 200)) {
  const { error } = await supabase.from("pokestash_sets").upsert(batch, { onConflict: "id" });
  if (error) throw error;
}
console.log(`Upserted ${setRows.length} sets`);

const cards = await fetchAll("/cards");
const cardRows = cards.map((card) => ({
  id: card.id,
  set_id: card.set.id,
  name: card.name,
  number: card.number,
  rarity: card.rarity ?? null,
  supertype: card.supertype,
  subtypes: card.subtypes ?? null,
  types: card.types ?? null,
  regulation_mark: card.regulationMark ?? null,
  legalities: card.legalities ?? null,
  artist: card.artist ?? null,
  image_small: card.images?.small ?? null,
  image_large: card.images?.large ?? null,
  hp: card.hp ?? null,
  evolves_from: card.evolvesFrom ?? null,
  updated_at: new Date().toISOString(),
}));

for (const [i, batch] of chunk(cardRows, 200).entries()) {
  const { error } = await supabase.from("pokestash_cards").upsert(batch, { onConflict: "id" });
  if (error) throw error;
  if (i % 10 === 0) console.log(`Card batches ${i + 1}…`);
}
console.log(`Upserted ${cardRows.length} cards`);
