-- BLFesport : suivi des annonces de nouveaux résultats par compte
create table if not exists public.match_announcements_seen (
  match_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (match_key, user_id)
);
alter table public.match_announcements_seen enable row level security;
grant select, insert on table public.match_announcements_seen to authenticated;
drop policy if exists "Members can read their announcement history" on public.match_announcements_seen;
create policy "Members can read their announcement history"
on public.match_announcements_seen for select to authenticated
using (auth.uid() = user_id);
drop policy if exists "Members can save their announcement history" on public.match_announcements_seen;
create policy "Members can save their announcement history"
on public.match_announcements_seen for insert to authenticated
with check (auth.uid() = user_id);
