-- Locks the dashboard's cloud data and progress photos to ONE account.
--
-- 1. In Supabase: Authentication > Users > Add user > Create new user.
--    Enter your email and a strong password, with "Auto Confirm User" on.
-- 2. Put that same email in the owner_email line below.
-- 3. Paste this whole file into the SQL Editor and run it.
--
-- Safe to run again. It does not delete any saved data or photos.

begin;

create table if not exists public.app_state (
  key text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_state enable row level security;

-- Signed-out visitors get nothing. Signed-in users still have to pass the policies.
revoke all on public.app_state from anon, public;
grant select, insert, update, delete on public.app_state to authenticated;

-- Private bucket: photos open only through short-lived signed links.
insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do update set public = false;

do $$
declare
  owner_email text := 'YOUR-EMAIL-HERE';
  owner_id uuid;
  p record;
begin
  select id into owner_id from auth.users where lower(email) = lower(trim(owner_email));
  if owner_id is null then
    raise exception 'No user with email "%". Create it under Authentication > Users, then set owner_email.', owner_email;
  end if;

  -- Remove every older rule for this table and bucket, including the public ones.
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'app_state' loop
    execute format('drop policy %I on public.app_state', p.policyname);
  end loop;
  for p in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and (coalesce(qual, '') || coalesce(with_check, '')) like '%progress-photos%' loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;

  execute format(
    'create policy "owner only" on public.app_state for all to authenticated
       using ((select auth.uid()) = %L::uuid)
       with check ((select auth.uid()) = %L::uuid)', owner_id, owner_id);
  execute format(
    'create policy "owner only progress-photos" on storage.objects for all to authenticated
       using (bucket_id = ''progress-photos'' and (select auth.uid()) = %L::uuid)
       with check (bucket_id = ''progress-photos'' and (select auth.uid()) = %L::uuid)', owner_id, owner_id);

  -- Live updates between devices.
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_state') then
    alter publication supabase_realtime add table public.app_state;
  end if;
end $$;

commit;
