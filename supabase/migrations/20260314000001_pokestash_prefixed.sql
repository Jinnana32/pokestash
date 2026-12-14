-- Pokestash tables for a shared Supabase project.
-- Uses pokestash_ prefix. Does NOT touch existing public.profiles or other apps.

create extension if not exists pg_trgm;

do $$ begin
  create type public.pokestash_collection_location as enum ('binder', 'stash', 'bulk');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pokestash_deck_format as enum ('standard', 'expanded');
exception when duplicate_object then null;
end $$;

create table if not exists public.pokestash_sets (
  id text primary key,
  name text not null,
  series text,
  release_date date,
  legalities jsonb,
  symbol_url text,
  logo_url text,
  printed_total integer,
  total integer,
  ptcgo_code text,
  updated_at timestamptz not null default now()
);

create table if not exists public.pokestash_cards (
  id text primary key,
  set_id text not null references public.pokestash_sets (id) on delete cascade,
  name text not null,
  number text not null,
  rarity text,
  supertype text not null,
  subtypes text[],
  types text[],
  regulation_mark text,
  legalities jsonb,
  artist text,
  image_small text,
  image_large text,
  hp text,
  evolves_from text,
  updated_at timestamptz not null default now()
);

create index if not exists pokestash_cards_name_trgm_idx
  on public.pokestash_cards using gin (name gin_trgm_ops);
create index if not exists pokestash_cards_set_id_idx
  on public.pokestash_cards (set_id);
create index if not exists pokestash_cards_rarity_idx
  on public.pokestash_cards (rarity);
create index if not exists pokestash_cards_supertype_idx
  on public.pokestash_cards (supertype);
create index if not exists pokestash_cards_number_idx
  on public.pokestash_cards (number);
create index if not exists pokestash_cards_set_number_idx
  on public.pokestash_cards (set_id, number);

create table if not exists public.pokestash_collection_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id text not null references public.pokestash_cards (id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  location public.pokestash_collection_location not null default 'binder',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, card_id, location)
);

create index if not exists pokestash_collection_items_user_id_idx
  on public.pokestash_collection_items (user_id);
create index if not exists pokestash_collection_items_card_id_idx
  on public.pokestash_collection_items (card_id);

create table if not exists public.pokestash_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  format public.pokestash_deck_format not null default 'standard',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pokestash_decks_user_id_idx
  on public.pokestash_decks (user_id);

create table if not exists public.pokestash_deck_cards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references public.pokestash_decks (id) on delete cascade,
  card_id text not null references public.pokestash_cards (id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  unique (deck_id, card_id)
);

create index if not exists pokestash_deck_cards_deck_id_idx
  on public.pokestash_deck_cards (deck_id);

create or replace function public.pokestash_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists pokestash_collection_items_updated_at on public.pokestash_collection_items;
create trigger pokestash_collection_items_updated_at
  before update on public.pokestash_collection_items
  for each row execute function public.pokestash_set_updated_at();

drop trigger if exists pokestash_decks_updated_at on public.pokestash_decks;
create trigger pokestash_decks_updated_at
  before update on public.pokestash_decks
  for each row execute function public.pokestash_set_updated_at();

alter table public.pokestash_sets enable row level security;
alter table public.pokestash_cards enable row level security;
alter table public.pokestash_collection_items enable row level security;
alter table public.pokestash_decks enable row level security;
alter table public.pokestash_deck_cards enable row level security;

-- Policies (drop/recreate so re-runs are safe)
drop policy if exists "pokestash sets read" on public.pokestash_sets;
drop policy if exists "pokestash sets insert" on public.pokestash_sets;
drop policy if exists "pokestash sets update" on public.pokestash_sets;
drop policy if exists "pokestash cards read" on public.pokestash_cards;
drop policy if exists "pokestash cards insert" on public.pokestash_cards;
drop policy if exists "pokestash cards update" on public.pokestash_cards;
drop policy if exists "pokestash collection select" on public.pokestash_collection_items;
drop policy if exists "pokestash collection insert" on public.pokestash_collection_items;
drop policy if exists "pokestash collection update" on public.pokestash_collection_items;
drop policy if exists "pokestash collection delete" on public.pokestash_collection_items;
drop policy if exists "pokestash decks select" on public.pokestash_decks;
drop policy if exists "pokestash decks insert" on public.pokestash_decks;
drop policy if exists "pokestash decks update" on public.pokestash_decks;
drop policy if exists "pokestash decks delete" on public.pokestash_decks;
drop policy if exists "pokestash deck cards select" on public.pokestash_deck_cards;
drop policy if exists "pokestash deck cards insert" on public.pokestash_deck_cards;
drop policy if exists "pokestash deck cards update" on public.pokestash_deck_cards;
drop policy if exists "pokestash deck cards delete" on public.pokestash_deck_cards;

create policy "pokestash sets read"
  on public.pokestash_sets for select to authenticated using (true);
create policy "pokestash sets insert"
  on public.pokestash_sets for insert to authenticated with check (true);
create policy "pokestash sets update"
  on public.pokestash_sets for update to authenticated using (true) with check (true);

create policy "pokestash cards read"
  on public.pokestash_cards for select to authenticated using (true);
create policy "pokestash cards insert"
  on public.pokestash_cards for insert to authenticated with check (true);
create policy "pokestash cards update"
  on public.pokestash_cards for update to authenticated using (true) with check (true);

create policy "pokestash collection select"
  on public.pokestash_collection_items for select
  using (auth.uid() = user_id);
create policy "pokestash collection insert"
  on public.pokestash_collection_items for insert
  with check (auth.uid() = user_id);
create policy "pokestash collection update"
  on public.pokestash_collection_items for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "pokestash collection delete"
  on public.pokestash_collection_items for delete
  using (auth.uid() = user_id);

create policy "pokestash decks select"
  on public.pokestash_decks for select using (auth.uid() = user_id);
create policy "pokestash decks insert"
  on public.pokestash_decks for insert with check (auth.uid() = user_id);
create policy "pokestash decks update"
  on public.pokestash_decks for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "pokestash decks delete"
  on public.pokestash_decks for delete using (auth.uid() = user_id);

create policy "pokestash deck cards select"
  on public.pokestash_deck_cards for select
  using (
    exists (
      select 1 from public.pokestash_decks d
      where d.id = deck_id and d.user_id = auth.uid()
    )
  );
create policy "pokestash deck cards insert"
  on public.pokestash_deck_cards for insert
  with check (
    exists (
      select 1 from public.pokestash_decks d
      where d.id = deck_id and d.user_id = auth.uid()
    )
  );
create policy "pokestash deck cards update"
  on public.pokestash_deck_cards for update
  using (
    exists (
      select 1 from public.pokestash_decks d
      where d.id = deck_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.pokestash_decks d
      where d.id = deck_id and d.user_id = auth.uid()
    )
  );
create policy "pokestash deck cards delete"
  on public.pokestash_deck_cards for delete
  using (
    exists (
      select 1 from public.pokestash_decks d
      where d.id = deck_id and d.user_id = auth.uid()
    )
  );
