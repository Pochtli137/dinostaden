-- Dinostaden i Supabase: projektet dinostaden (ref eankydzkdvjrprqjaeyi,
-- eu-north-1, gratisnivån), skapat 2026-11-21. Profilernas molnkopia för
-- web/src/save.js. Samma innehåll som de tre migreringarna i projektet
-- (profiles, claim_profile_private, profiles_owner_delete), samlat i
-- slutläget. Anonym inloggning är påslagen i Auth (Management API,
-- external_anonymous_users_enabled).

create table public.profiles (
  id uuid primary key,
  owners uuid[] not null,                -- de anonyma användare (enheter) som har profilen
  code text not null unique check (code ~ '^DINO-[A-Z0-9]{6}$'),
  data jsonb not null,                   -- profilen som i save.js, utan enhetens fält
  progress integer not null default 0 check (progress >= 0),   -- save.js progressOf()
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (octet_length(data::text) < 16384),
  check (cardinality(owners) between 1 and 16)
);
create index profiles_owners_gin on public.profiles using gin (owners);
alter table public.profiles enable row level security;

create policy "ägaren läser" on public.profiles for select to authenticated
  using ((select auth.uid()) = any (owners));
create policy "ägaren skapar" on public.profiles for insert to authenticated
  with check (owners = array[(select auth.uid())]);
create policy "ägaren skriver" on public.profiles for update to authenticated
  using ((select auth.uid()) = any (owners))
  with check ((select auth.uid()) = any (owners));
create policy "ägaren tar bort" on public.profiles for delete to authenticated
  using ((select auth.uid()) = any (owners));

-- klienten ändrar bara innehållet, aldrig ägarna eller koden
revoke all on public.profiles from anon, authenticated;
grant select, insert, delete on public.profiles to authenticated;
grant update (data, progress, updated_at) on public.profiles to authenticated;

-- den som kommit längst vinner: lägre progress lämnar raden orörd
create function public.profiles_keep_furthest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.progress < old.progress then
    return old;
  end if;
  return new;
end $$;
create trigger profiles_keep_furthest before update on public.profiles
  for each row execute function public.profiles_keep_furthest();
revoke all on function public.profiles_keep_furthest() from public, anon, authenticated;

-- det privilegierade i ett schema som API:t inte visar
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table private.profile_code_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index profile_code_attempts_user_at on private.profile_code_attempts (user_id, at);
alter table private.profile_code_attempts enable row level security;
revoke all on private.profile_code_attempts from public, anon, authenticated;

-- profilkoden: hämtar profilen och gör den som frågar till ägare; högst
-- tio fel per användare och timme
create function private.claim_profile(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c text;
  r public.profiles;
begin
  if uid is null then
    raise exception 'inte inloggad' using errcode = '28000';
  end if;
  if (select count(*) from private.profile_code_attempts a
      where a.user_id = uid and a.at > now() - interval '1 hour') >= 10 then
    raise exception 'för många försök' using errcode = 'P0001';
  end if;
  c := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if c like 'DINO%' then c := substr(c, 5); end if;
  c := 'DINO-' || c;
  select * into r from public.profiles p where p.code = c;
  if not found then
    insert into private.profile_code_attempts (user_id) values (uid);
    delete from private.profile_code_attempts a where a.at < now() - interval '1 day';
    return null;
  end if;
  if not (uid = any (r.owners)) then
    update public.profiles p set owners = array_append(p.owners, uid) where p.id = r.id
      returning * into r;
  end if;
  return jsonb_build_object('id', r.id, 'code', r.code, 'data', r.data, 'progress', r.progress, 'updated_at', r.updated_at);
end $$;
revoke all on function private.claim_profile(text) from public, anon;
grant execute on function private.claim_profile(text) to authenticated;

create function public.claim_profile(p_code text) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.claim_profile(p_code);
$$;
revoke all on function public.claim_profile(text) from public, anon;
grant execute on function public.claim_profile(text) to authenticated;
