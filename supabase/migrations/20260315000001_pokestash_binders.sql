-- Virtual binders: binders -> pages -> slots.
-- Slots reference catalog cards; ownership is validated against
-- pokestash_collection_items so inventory is never duplicated.
-- Idempotent: scripts/migrate.mjs re-applies every file.

do $$ begin
  create type public.pokestash_binder_visibility as enum ('private', 'unlisted', 'public');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pokestash_binder_status as enum ('draft', 'published');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pokestash_slot_availability as enum ('showcase', 'trade', 'sale');
exception when duplicate_object then null;
end $$;

create table if not exists public.pokestash_binders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  cover_image_url text,
  owner_display_name text,
  visibility public.pokestash_binder_visibility not null default 'private',
  status public.pokestash_binder_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pokestash_binders_user_id_idx
  on public.pokestash_binders (user_id);

create table if not exists public.pokestash_binder_pages (
  id uuid primary key default gen_random_uuid(),
  binder_id uuid not null references public.pokestash_binders (id) on delete cascade,
  name text,
  page_order integer not null check (page_order >= 0),
  layout text not null default '3x3',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (binder_id, page_order)
);

create index if not exists pokestash_binder_pages_binder_id_idx
  on public.pokestash_binder_pages (binder_id);

create table if not exists public.pokestash_binder_slots (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pokestash_binder_pages (id) on delete cascade,
  card_id text not null references public.pokestash_cards (id) on delete cascade,
  slot_index integer not null check (slot_index >= 0),
  availability public.pokestash_slot_availability not null default 'showcase',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (page_id, slot_index)
);

create index if not exists pokestash_binder_slots_page_id_idx
  on public.pokestash_binder_slots (page_id);
create index if not exists pokestash_binder_slots_card_id_idx
  on public.pokestash_binder_slots (card_id);

drop trigger if exists pokestash_binders_updated_at on public.pokestash_binders;
create trigger pokestash_binders_updated_at
  before update on public.pokestash_binders
  for each row execute function public.pokestash_set_updated_at();

drop trigger if exists pokestash_binder_pages_updated_at on public.pokestash_binder_pages;
create trigger pokestash_binder_pages_updated_at
  before update on public.pokestash_binder_pages
  for each row execute function public.pokestash_set_updated_at();

drop trigger if exists pokestash_binder_slots_updated_at on public.pokestash_binder_slots;
create trigger pokestash_binder_slots_updated_at
  before update on public.pokestash_binder_slots
  for each row execute function public.pokestash_set_updated_at();

-- A card can only be placed (across all of a user's binders) as many
-- times as the user owns it in their collection.
create or replace function public.pokestash_check_binder_slot_owned()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_user uuid;
  v_owned integer;
  v_used integer;
begin
  select b.user_id into v_user
  from pokestash_binder_pages p
  join pokestash_binders b on b.id = p.binder_id
  where p.id = new.page_id;

  select coalesce(sum(quantity), 0) into v_owned
  from pokestash_collection_items
  where user_id = v_user and card_id = new.card_id;

  select count(*) into v_used
  from pokestash_binder_slots s
  join pokestash_binder_pages p on p.id = s.page_id
  join pokestash_binders b on b.id = p.binder_id
  where b.user_id = v_user and s.card_id = new.card_id;

  if v_used > v_owned then
    raise exception 'Not enough copies of % in your collection (own %, placed %)',
      new.card_id, v_owned, v_used
      using errcode = '23514';
  end if;

  return null;
end;
$$;

drop trigger if exists pokestash_binder_slots_owned on public.pokestash_binder_slots;
create trigger pokestash_binder_slots_owned
  after insert or update of card_id, page_id on public.pokestash_binder_slots
  for each row execute function public.pokestash_check_binder_slot_owned();

-- Readable = owner, or public/unlisted (unlisted relies on the unguessable id).
create or replace function public.pokestash_binder_readable(p_binder_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from pokestash_binders b
    where b.id = p_binder_id
      and (b.user_id = auth.uid() or b.visibility in ('public', 'unlisted'))
  );
$$;

create or replace function public.pokestash_binder_owned(p_binder_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from pokestash_binders b
    where b.id = p_binder_id and b.user_id = auth.uid()
  );
$$;

-- Saves binder metadata + full page/slot layout in one transaction.
-- Runs as the caller so RLS and the ownership trigger still apply.
create or replace function public.pokestash_save_binder(
  p_binder_id uuid,
  p_binder jsonb,
  p_pages jsonb
)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_page jsonb;
  v_now timestamptz := now();
begin
  if not pokestash_binder_owned(p_binder_id) then
    raise exception 'Binder not found' using errcode = '42501';
  end if;

  update pokestash_binders set
    name = coalesce(nullif(trim(p_binder->>'name'), ''), name),
    description = case when p_binder ? 'description'
      then nullif(trim(p_binder->>'description'), '') else description end,
    cover_image_url = case when p_binder ? 'cover_image_url'
      then nullif(p_binder->>'cover_image_url', '') else cover_image_url end,
    visibility = coalesce(
      (p_binder->>'visibility')::pokestash_binder_visibility, visibility),
    status = 'published',
    updated_at = v_now
  where id = p_binder_id;

  delete from pokestash_binder_pages where binder_id = p_binder_id;

  for v_page in select * from jsonb_array_elements(coalesce(p_pages, '[]'::jsonb)) loop
    insert into pokestash_binder_pages (id, binder_id, name, page_order, layout)
    values (
      (v_page->>'id')::uuid,
      p_binder_id,
      nullif(trim(v_page->>'name'), ''),
      (v_page->>'page_order')::integer,
      coalesce(v_page->>'layout', '3x3')
    );

    insert into pokestash_binder_slots (page_id, card_id, slot_index, availability)
    select
      (v_page->>'id')::uuid,
      s->>'card_id',
      (s->>'slot_index')::integer,
      coalesce((s->>'availability')::pokestash_slot_availability, 'showcase')
    from jsonb_array_elements(coalesce(v_page->'slots', '[]'::jsonb)) s;
  end loop;

  return v_now;
end;
$$;

grant execute on function public.pokestash_save_binder(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.pokestash_binder_readable(uuid) to anon, authenticated;
grant execute on function public.pokestash_binder_owned(uuid) to authenticated;

alter table public.pokestash_binders enable row level security;
alter table public.pokestash_binder_pages enable row level security;
alter table public.pokestash_binder_slots enable row level security;

drop policy if exists "pokestash binders select" on public.pokestash_binders;
drop policy if exists "pokestash binders insert" on public.pokestash_binders;
drop policy if exists "pokestash binders update" on public.pokestash_binders;
drop policy if exists "pokestash binders delete" on public.pokestash_binders;
drop policy if exists "pokestash binder pages select" on public.pokestash_binder_pages;
drop policy if exists "pokestash binder pages write" on public.pokestash_binder_pages;
drop policy if exists "pokestash binder slots select" on public.pokestash_binder_slots;
drop policy if exists "pokestash binder slots write" on public.pokestash_binder_slots;

create policy "pokestash binders select"
  on public.pokestash_binders for select
  using (auth.uid() = user_id or visibility in ('public', 'unlisted'));
create policy "pokestash binders insert"
  on public.pokestash_binders for insert
  with check (auth.uid() = user_id);
create policy "pokestash binders update"
  on public.pokestash_binders for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "pokestash binders delete"
  on public.pokestash_binders for delete
  using (auth.uid() = user_id);

create policy "pokestash binder pages select"
  on public.pokestash_binder_pages for select
  using (public.pokestash_binder_readable(binder_id));
create policy "pokestash binder pages write"
  on public.pokestash_binder_pages for all
  using (public.pokestash_binder_owned(binder_id))
  with check (public.pokestash_binder_owned(binder_id));

create policy "pokestash binder slots select"
  on public.pokestash_binder_slots for select
  using (
    exists (
      select 1 from public.pokestash_binder_pages p
      where p.id = page_id and public.pokestash_binder_readable(p.binder_id)
    )
  );
create policy "pokestash binder slots write"
  on public.pokestash_binder_slots for all
  using (
    exists (
      select 1 from public.pokestash_binder_pages p
      where p.id = page_id and public.pokestash_binder_owned(p.binder_id)
    )
  )
  with check (
    exists (
      select 1 from public.pokestash_binder_pages p
      where p.id = page_id and public.pokestash_binder_owned(p.binder_id)
    )
  );

-- Catalog is public TCG data; signed-out viewers of shared binders need it.
drop policy if exists "pokestash sets anon read" on public.pokestash_sets;
create policy "pokestash sets anon read"
  on public.pokestash_sets for select to anon using (true);
drop policy if exists "pokestash cards anon read" on public.pokestash_cards;
create policy "pokestash cards anon read"
  on public.pokestash_cards for select to anon using (true);
