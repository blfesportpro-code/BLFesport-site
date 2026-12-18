-- BLFesport — durcissement complémentaire de Supabase
-- À exécuter une seule fois dans l'éditeur SQL du projet Supabase.
-- Ne contient aucune clé secrète et ne modifie pas les données existantes.

begin;

-- Un membre peut créer son profil (id + pseudo), mais modifier uniquement avatar_url.
-- Le trigger existant continue de verrouiller définitivement le pseudo.
revoke insert, update on table public.profiles from authenticated;
grant insert (id, pseudo) on table public.profiles to authenticated;
grant update (avatar_url) on table public.profiles to authenticated;

-- Limite la taille des identifiants de réactions et d'annonces.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'match_flames_match_key_length'
      and conrelid = 'public.match_flames'::regclass
  ) then
    alter table public.match_flames
      add constraint match_flames_match_key_length
      check (char_length(btrim(match_key)) between 1 and 160) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'match_announcements_seen_key_length'
      and conrelid = 'public.match_announcements_seen'::regclass
  ) then
    alter table public.match_announcements_seen
      add constraint match_announcements_seen_key_length
      check (char_length(btrim(match_key)) between 1 and 160) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'match_result_announcements_seen_id_length'
      and conrelid = 'public.match_result_announcements_seen'::regclass
  ) then
    alter table public.match_result_announcements_seen
      add constraint match_result_announcements_seen_id_length
      check (char_length(btrim(match_id)) between 1 and 160) not valid;
  end if;
end
$$;

alter table public.match_flames
  validate constraint match_flames_match_key_length;
alter table public.match_announcements_seen
  validate constraint match_announcements_seen_key_length;
alter table public.match_result_announcements_seen
  validate constraint match_result_announcements_seen_id_length;

-- Les avatars restent publics, mais seuls les fichiers avatar.<extension>
-- placés dans le dossier UUID de leur propriétaire sont acceptés.
drop policy if exists "Avatar images are public" on storage.objects;
create policy "Avatar images are public"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'profile-avatars'
  and name ~ '^[0-9a-fA-F-]{36}/avatar[.](png|jpg|webp)$'
);

drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-avatars'
  and name ~ ('^' || auth.uid()::text || '/avatar[.](png|jpg|webp)$')
);

drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-avatars'
  and name ~ ('^' || auth.uid()::text || '/avatar[.](png|jpg|webp)$')
)
with check (
  bucket_id = 'profile-avatars'
  and name ~ ('^' || auth.uid()::text || '/avatar[.](png|jpg|webp)$')
);

drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and name ~ ('^' || auth.uid()::text || '/avatar[.](png|jpg|webp)$')
);

commit;
