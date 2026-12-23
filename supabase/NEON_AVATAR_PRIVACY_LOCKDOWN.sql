-- Make NEON profile photos private at the Storage layer.
begin;

create or replace function neon_private.can_view_avatar(p_owner_id_text text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profile_private pp
    where pp.user_id::text = p_owner_id_text
      and (
        pp.user_id = (select auth.uid())
        or pp.avatar_visibility = 'everyone'
        or (
          pp.avatar_visibility = 'contacts'
          and exists (
            select 1 from public.contacts c
            where c.user_id = pp.user_id
              and c.contact_id = (select auth.uid())
          )
        )
      )
  );
$function$;

revoke all on function neon_private.can_view_avatar(text) from public, anon;
grant usage on schema neon_private to authenticated;
grant execute on function neon_private.can_view_avatar(text) to authenticated;

drop policy if exists "NEON avatars public read" on storage.objects;
drop policy if exists "NEON avatars visible by owner or allowed contacts" on storage.objects;
create policy "NEON avatars visible by owner or allowed contacts"
on storage.objects for select to authenticated
using (
  bucket_id = 'neon-avatars'
  and neon_private.can_view_avatar((storage.foldername(name))[1])
);

update storage.buckets set public = false where id = 'neon-avatars';

commit;