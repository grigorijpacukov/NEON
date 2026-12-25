-- NEON Music personal library and playlists
-- User-owned rows only. Track media stays at the original provider; NEON stores metadata and source URLs.
create table if not exists public.neon_music_library (
  user_id uuid not null references auth.users(id) on delete cascade,
  track_key text not null check (char_length(track_key) between 1 and 512),
  title text not null check (char_length(title) between 1 and 300),
  artist text not null default '' check (char_length(artist) <= 300),
  source text not null check (source in ('internet_archive','youtube','direct_audio')),
  source_url text not null check (char_length(source_url) <= 2048),
  stream_url text not null default '' check (char_length(stream_url) <= 2048),
  license_url text,
  license_label text not null default '' check (char_length(license_label) <= 200),
  artwork_url text,
  favorite boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (user_id, track_key)
);
create index if not exists neon_music_library_user_added_idx
  on public.neon_music_library (user_id, added_at desc);

create table if not exists public.neon_music_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  track_keys jsonb not null default '[]'::jsonb check (jsonb_typeof(track_keys) = 'array'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists neon_music_playlists_user_created_idx
  on public.neon_music_playlists (user_id, created_at);

alter table public.neon_music_library enable row level security;
alter table public.neon_music_playlists enable row level security;

drop policy if exists "Users manage own music library" on public.neon_music_library;
create policy "Users manage own music library"
  on public.neon_music_library for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own music playlists" on public.neon_music_playlists;
create policy "Users manage own music playlists"
  on public.neon_music_playlists for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.neon_music_library to authenticated;
grant select, insert, update, delete on public.neon_music_playlists to authenticated;
