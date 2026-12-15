-- Optional cover art for decks (a card image URL). Idempotent.
alter table public.pokestash_decks
  add column if not exists cover_image_url text;
