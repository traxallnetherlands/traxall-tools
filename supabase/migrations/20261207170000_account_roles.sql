create type public.app_role as enum ('administrator', 'user');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role public.app_role not null default 'user',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (role) on public.profiles to authenticated;

create or replace function public.is_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'administrator'
  );
$$;

revoke all on function public.is_administrator() from public, anon;
grant execute on function public.is_administrator() to authenticated;

create policy "Users can read their own profile; administrators can read all"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or (select public.is_administrator()));

create policy "Only administrators can change roles"
  on public.profiles
  for update
  to authenticated
  using ((select public.is_administrator()))
  with check ((select public.is_administrator()));

create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    case
      when new.email_confirmed_at is not null
        and lower(new.email) = 'joey.vanesch@traxall.nl'
      then 'administrator'::public.app_role
      else 'user'::public.app_role
    end
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name,
        role = case
          when new.email_confirmed_at is not null
            and lower(new.email) = 'joey.vanesch@traxall.nl'
          then 'administrator'::public.app_role
          else public.profiles.role
        end;

  return new;
end;
$$;

revoke all on function public.sync_auth_user_profile() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.sync_auth_user_profile();

create trigger on_auth_user_updated
  after update of email, email_confirmed_at, raw_user_meta_data on auth.users
  for each row execute function public.sync_auth_user_profile();

insert into public.profiles (id, email, full_name, role)
select
  id,
  lower(email),
  coalesce(nullif(raw_user_meta_data ->> 'full_name', ''), split_part(email, '@', 1)),
  case
    when email_confirmed_at is not null
      and lower(email) = 'joey.vanesch@traxall.nl'
    then 'administrator'::public.app_role
    else 'user'::public.app_role
  end
from auth.users
on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name,
      role = case
        when excluded.email = 'joey.vanesch@traxall.nl'
          and excluded.role = 'administrator'::public.app_role
        then 'administrator'::public.app_role
        else public.profiles.role
      end;
