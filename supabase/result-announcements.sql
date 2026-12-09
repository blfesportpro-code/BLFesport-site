-- BLFesport : mémorisation des annonces de nouveaux résultats par compte
create table if not exists public.match_result_announcements_seen (
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id text not null,
  seen_at timestamptz not null default now(),
  primary key (user_id, match_id)
);

alter table public.match_result_announcements_seen enable row level security;

grant select, insert on table public.match_result_announcements_seen to authenticated;

drop policy if exists "Users can read their own result announcements" on public.match_result_announcements_seen;
create policy "Users can read their own result announcements"
on public.match_result_announcements_seen for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can mark their own result announcements seen" on public.match_result_announcements_seen;
create policy "Users can mark their own result announcements seen"
on public.match_result_announcements_seen for insert to authenticated
with check (auth.uid() = user_id);
