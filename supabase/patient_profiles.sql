begin;

create table public.patient_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 100),
  created_at timestamptz not null default now()
);

alter table public.patient_profiles enable row level security;

revoke all on table public.patient_profiles from public, anon, authenticated;
grant select on table public.patient_profiles to authenticated;
grant insert (id, full_name), update (full_name)
  on table public.patient_profiles to authenticated;

create policy "Read own profile"
  on public.patient_profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Create own profile"
  on public.patient_profiles for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Update own profile"
  on public.patient_profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

commit;
