-- ═══════════════════════════════════════════════════════════════
-- AIET Bus Tracking — Supabase schema, RLS policies & storage
-- Idempotent: safe to re-run (tables, functions, triggers, policies).
-- Apply with: node scripts/seed-supabase.mjs
-- ═══════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ── Tables ────────────────────────────────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('bus', 'student', 'admin')),
  full_name text not null,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  photo_url text,
  license_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.buses (
  id text primary key,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  bus_number text not null unique,
  route_name text not null,
  route_label text,
  route_polyline jsonb not null default '[]'::jsonb,
  driver_id uuid references public.drivers (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  bus_id text not null references public.buses (id) on delete cascade,
  name text not null,
  short_name text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  sequence_order integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null,
  phone text,
  roll_number text,
  bus_id text references public.buses (id) on delete set null,
  stop_id uuid references public.stops (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists drivers_full_name_idx on public.drivers (full_name);
create index if not exists buses_driver_id_idx on public.buses (driver_id);
create index if not exists stops_bus_order_idx on public.stops (bus_id, sequence_order);
create index if not exists students_bus_id_idx on public.students (bus_id);
create index if not exists students_stop_id_idx on public.students (stop_id);

-- ── updated_at helper ─────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists drivers_set_updated_at on public.drivers;
create trigger drivers_set_updated_at
  before update on public.drivers
  for each row execute function public.set_updated_at();

drop trigger if exists buses_set_updated_at on public.buses;
create trigger buses_set_updated_at
  before update on public.buses
  for each row execute function public.set_updated_at();

drop trigger if exists students_set_updated_at on public.students;
create trigger students_set_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- ── Auth helpers (SECURITY DEFINER so RLS policies never recurse) ──

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.current_bus_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select id from public.buses where auth_user_id = auth.uid();
$$;

revoke all on function public.current_user_role() from public;
revoke all on function public.current_bus_id() from public;
grant execute on function public.current_user_role() to authenticated, service_role;
grant execute on function public.current_bus_id() to authenticated, service_role;

-- ── Auto-create a profile whenever an auth user is created ────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_role text := new.raw_user_meta_data ->> 'role';
  safe_role text := case when meta_role in ('bus', 'student', 'admin') then meta_role else 'student' end;
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    safe_role,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do update
    set role = excluded.role,
        full_name = excluded.full_name,
        phone = coalesce(excluded.phone, public.profiles.phone);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Table privileges ──────────────────────────────────────────
-- New Supabase projects do not grant table privileges to `authenticated`
-- automatically; Row Level Security below still decides which rows are visible.

grant usage on schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.drivers to authenticated;
grant select, insert, update, delete on public.buses to authenticated;
grant select, insert, update, delete on public.stops to authenticated;
grant select, insert, update, delete on public.students to authenticated;

-- ── Row Level Security ────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.drivers enable row level security;
alter table public.buses enable row level security;
alter table public.stops enable row level security;
alter table public.students enable row level security;

-- profiles: read own profile (or everything as admin); only admins update
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- drivers: every signed-in user reads; bus accounts + admins manage (CRUD)
drop policy if exists "drivers_select_authenticated" on public.drivers;
create policy "drivers_select_authenticated" on public.drivers
  for select to authenticated
  using (true);

drop policy if exists "drivers_insert_staff" on public.drivers;
create policy "drivers_insert_staff" on public.drivers
  for insert to authenticated
  with check (public.current_user_role() in ('bus', 'admin'));

drop policy if exists "drivers_update_staff" on public.drivers;
create policy "drivers_update_staff" on public.drivers
  for update to authenticated
  using (public.current_user_role() in ('bus', 'admin'))
  with check (public.current_user_role() in ('bus', 'admin'));

drop policy if exists "drivers_delete_staff" on public.drivers;
create policy "drivers_delete_staff" on public.drivers
  for delete to authenticated
  using (public.current_user_role() in ('bus', 'admin'));

-- buses: every signed-in user reads; a bus account may update its own bus
-- (driver reassignment), admins manage all buses
drop policy if exists "buses_select_authenticated" on public.buses;
create policy "buses_select_authenticated" on public.buses
  for select to authenticated
  using (true);

drop policy if exists "buses_update_own_or_admin" on public.buses;
create policy "buses_update_own_or_admin" on public.buses
  for update to authenticated
  using (public.current_user_role() = 'admin' or auth_user_id = auth.uid())
  with check (public.current_user_role() = 'admin' or auth_user_id = auth.uid());

drop policy if exists "buses_insert_admin" on public.buses;
create policy "buses_insert_admin" on public.buses
  for insert to authenticated
  with check (public.current_user_role() = 'admin');

drop policy if exists "buses_delete_admin" on public.buses;
create policy "buses_delete_admin" on public.buses
  for delete to authenticated
  using (public.current_user_role() = 'admin');

-- stops: every signed-in user reads; admins manage
drop policy if exists "stops_select_authenticated" on public.stops;
create policy "stops_select_authenticated" on public.stops
  for select to authenticated
  using (true);

drop policy if exists "stops_insert_admin" on public.stops;
create policy "stops_insert_admin" on public.stops
  for insert to authenticated
  with check (public.current_user_role() = 'admin');

drop policy if exists "stops_update_admin" on public.stops;
create policy "stops_update_admin" on public.stops
  for update to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "stops_delete_admin" on public.stops;
create policy "stops_delete_admin" on public.stops
  for delete to authenticated
  using (public.current_user_role() = 'admin');

-- students: bus accounts read only their own bus's students; students read
-- only their own record; admins read everything. Only admins write.
drop policy if exists "students_select_scoped" on public.students;
create policy "students_select_scoped" on public.students
  for select to authenticated
  using (
    public.current_user_role() = 'admin'
    or bus_id = public.current_bus_id()
    or auth_user_id = auth.uid()
  );

drop policy if exists "students_insert_admin" on public.students;
create policy "students_insert_admin" on public.students
  for insert to authenticated
  with check (public.current_user_role() = 'admin');

drop policy if exists "students_update_admin" on public.students;
create policy "students_update_admin" on public.students
  for update to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "students_delete_admin" on public.students;
create policy "students_delete_admin" on public.students
  for delete to authenticated
  using (public.current_user_role() = 'admin');

-- ── Storage bucket for driver photos ──────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'driver-photos',
  'driver-photos',
  true,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "driver_photos_read" on storage.objects;
create policy "driver_photos_read" on storage.objects
  for select
  using (bucket_id = 'driver-photos');

drop policy if exists "driver_photos_insert_staff" on storage.objects;
create policy "driver_photos_insert_staff" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'driver-photos' and public.current_user_role() in ('bus', 'admin'));

drop policy if exists "driver_photos_update_staff" on storage.objects;
create policy "driver_photos_update_staff" on storage.objects
  for update to authenticated
  using (bucket_id = 'driver-photos' and public.current_user_role() in ('bus', 'admin'))
  with check (bucket_id = 'driver-photos' and public.current_user_role() in ('bus', 'admin'));

drop policy if exists "driver_photos_delete_staff" on storage.objects;
create policy "driver_photos_delete_staff" on storage.objects
  for delete to authenticated
  using (bucket_id = 'driver-photos' and public.current_user_role() in ('bus', 'admin'));
