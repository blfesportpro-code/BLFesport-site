-- BLFesport : réactions 🔥 sur les résultats de compétition
create table if not exists public.match_flames (
  match_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match_key, user_id)
);

alter table public.match_flames enable row level security;

grant select on table public.match_flames to anon, authenticated;
grant insert, delete on table public.match_flames to authenticated;

drop policy if exists "Flames are publicly readable" on public.match_flames;
create policy "Flames are publicly readable"
on public.match_flames for select to anon, authenticated using (true);

drop policy if exists "Members can add their own flame" on public.match_flames;
create policy "Members can add their own flame"
on public.match_flames for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Members can remove their own flame" on public.match_flames;
create policy "Members can remove their own flame"
on public.match_flames for delete to authenticated
using (auth.uid() = user_id);
