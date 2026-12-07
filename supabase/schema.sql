-- 旅食地图 · Supabase 云端共享笔记与「同想去」投票表结构
-- 在 Supabase 控制台 -> SQL Editor 中整段粘贴运行即可

create table if not exists public.place_notes (
  id text primary key,
  place_id text not null,
  author_name text not null,
  content text not null,
  tags text[] not null default '{}',
  client_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_place_notes_place_created
  on public.place_notes (place_id, created_at desc);

create index if not exists idx_place_notes_created_at
  on public.place_notes (created_at desc);

create table if not exists public.place_votes (
  place_id text not null,
  client_id text not null,
  created_at timestamptz not null default now(),
  primary key (place_id, client_id)
);

grant usage on schema public to anon, authenticated;
grant select, insert, delete on public.place_notes to anon, authenticated;
grant select, insert, delete on public.place_votes to anon, authenticated;

alter table public.place_notes enable row level security;
alter table public.place_votes enable row level security;

drop policy if exists "public_read_notes" on public.place_notes;
create policy "public_read_notes"
  on public.place_notes for select
  to anon, authenticated
  using (true);

drop policy if exists "public_insert_notes" on public.place_notes;
create policy "public_insert_notes"
  on public.place_notes for insert
  to anon, authenticated
  with check (
    char_length(trim(author_name)) between 1 and 30
    and (char_length(trim(content)) between 1 and 500 or array_length(tags, 1) > 0)
    and char_length(client_id) between 6 and 80
  );

drop policy if exists "public_delete_own_notes" on public.place_notes;
create policy "public_delete_own_notes"
  on public.place_notes for delete
  to anon, authenticated
  using (true);

drop policy if exists "public_read_votes" on public.place_votes;
create policy "public_read_votes"
  on public.place_votes for select
  to anon, authenticated
  using (true);

drop policy if exists "public_insert_votes" on public.place_votes;
create policy "public_insert_votes"
  on public.place_votes for insert
  to anon, authenticated
  with check (
    char_length(client_id) between 6 and 80
    and char_length(place_id) between 1 and 120
  );

drop policy if exists "public_delete_votes" on public.place_votes;
create policy "public_delete_votes"
  on public.place_votes for delete
  to anon, authenticated
  using (true);
