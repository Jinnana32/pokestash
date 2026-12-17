# Poke Sash TCG

Collect. Build. Battle. Inventory your Pokémon TCG collection (binder / stash / bulk), then build decks from what you own. Missing cards stay visible but greyed out in draft mode — same idea as TCG Live / Limitless, with **your** card pool.

## Stack

- Next.js (App Router) + TypeScript
- TanStack Query
- Tailwind CSS + shadcn/ui
- Supabase (Auth + Postgres + RLS)
- Live card search via [TCGdex](https://tcgdex.dev/sdks/typescript) (free). Cards you add are upserted into Supabase for collection/deck FKs.

## Setup

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Paste URL + anon key + service role key into `.env.local`.
3. Run the **prefixed** migration (safe on shared projects — does not touch existing `profiles` / other apps):

   Paste [`supabase/migrations/20260314000001_pokestash_prefixed.sql`](supabase/migrations/20260314000001_pokestash_prefixed.sql) into the SQL editor and Run.

   Or set `SUPABASE_DB_PASSWORD` / `DATABASE_URL` and:

```bash
npm run db:migrate
```

   Tables created: `pokestash_sets`, `pokestash_cards`, `pokestash_collection_items`, `pokestash_decks`, `pokestash_deck_cards`.
4. Auth → enable **Email** provider. For local testing, disable **Confirm email** so register/sign-in works without inbox access.
5. Auth → URL configuration (optional for password auth):
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback`

   You can also create users manually under Authentication → Users and sign in on `/login`.

### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Search uses TCGdex — no full catalog sync required.

## Features

| Area | What you get |
|------|----------------|
| **Collection** | Search catalog, set quantity + location (binder/stash/bulk) |
| **CSV import** | Downloadable template → preview match → upsert quantities |
| **Deck builder** | Format filters, ownership greying, missing list, export decklist text |
| **Accounts** | Supabase Auth (Google + magic link), data scoped with RLS |

## CSV template

Columns:

```text
card_id,set_id,number,name,quantity,location,notes
```

- Prefer `card_id` (e.g. `sv3-15`).
- Or resolve with `set_id` + `number`.
- `location`: `binder` | `stash` | `bulk` (default `binder`).
- Import **adds** to existing quantity for the same card + location.

Download from the Collection page or `/api/collection/template`.

## Env reference

See [`.env.example`](.env.example).

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser/auth key (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Catalog sync (server only) |
| `RARITYDB_API_KEY` | Upstream card API |
| `RARITYDB_BASE_URL` | Defaults to `https://api.pokemontcg.io/v2` |
| `CATALOG_SYNC_SECRET` | Optional header auth for sync route |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL for auth redirects |
