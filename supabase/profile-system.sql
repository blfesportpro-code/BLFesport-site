-- BLFesport : profils, pseudo définitif et photos de profil
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null check (char_length(btrim(pseudo)) between 2 and 18),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Droits SQL nécessaires en plus des politiques RLS.
grant usage on schema public to authenticated;
grant select on table public.profiles to anon, authenticated;
grant insert, update on table public.profiles to authenticated;

drop policy if exists "Profiles are readable by authenticated users" on public.profiles;
create policy "Profiles are readable by visitors"
on public.profiles for select to anon, authenticated using (true);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
on public.profiles for insert to authenticated with check (auth.uid() = id);

drop policy if exists "Users can update only their avatar" on public.profiles;
create policy "Users can update only their avatar"
on public.profiles for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.protect_profile_pseudo()
returns trigger language plpgsql as $$
begin
  if new.pseudo is distinct from old.pseudo then
    raise exception 'Le pseudo BLFesport est définitif et ne peut pas être modifié.';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_pseudo_is_immutable on public.profiles;
create trigger profiles_pseudo_is_immutable
before update on public.profiles
for each row execute function public.protect_profile_pseudo();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "Avatar images are public" on storage.objects;
create policy "Avatar images are public"
on storage.objects for select using (bucket_id = 'profile-avatars');

drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar"
on storage.objects for insert to authenticated
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar"
on storage.objects for update to authenticated
using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar"
on storage.objects for delete to authenticated
using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
