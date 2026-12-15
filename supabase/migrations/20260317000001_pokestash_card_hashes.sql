-- Perceptual-hash index for deck image import. One row per reference card,
-- pointing at the existing catalog row; this is not a second card catalog.
create table if not exists public.pokestash_card_hashes (
  card_id text primary key references public.pokestash_cards (id) on delete cascade,
  image_url text not null,
  card_dhash text not null,
  art_phash text not null,
  art_dhash text not null,
  art_color smallint[] not null,
  art_layout text not null,
  hash_version smallint not null,
  computed_at timestamptz not null default now()
);

create index if not exists pokestash_card_hashes_computed_at_idx
  on public.pokestash_card_hashes (computed_at desc);

alter table public.pokestash_card_hashes enable row level security;

drop policy if exists "pokestash_card_hashes_read" on public.pokestash_card_hashes;
create policy "pokestash_card_hashes_read"
  on public.pokestash_card_hashes for select
  to authenticated
  using (true);
