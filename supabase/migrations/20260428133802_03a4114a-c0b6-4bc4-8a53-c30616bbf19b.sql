
-- Roles enum
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'app_role'
          AND typnamespace = 'public'::regnamespace
    ) THEN
        CREATE TYPE public.app_role AS ENUM ('admin', 'customer', 'technician');
    END IF;
END
$$;
-- Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  email text,
  specialty text,
  city text,
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- User roles
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, role)
);
alter table public.user_roles enable row level security;

DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id AND role = _role
      )
    $body$;
  $function$;
END
$$;

DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
    RETURNS public.app_role
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT role
      FROM public.user_roles
      WHERE user_id = _user_id
      LIMIT 1
    $body$;
  $function$;
END
$$;

-- OTP codes for email verification
create table if not exists public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code text not null,
  expires_at timestamptz not null,
  consumed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.otp_codes enable row level security;
create index if not exists otp_codes_email_code_idx on public.otp_codes (email, code);

-- Jobs
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  technician_id uuid references auth.users(id) on delete set null,
  title text not null,
  description text not null,
  specialty text not null,
  city text,
  budget numeric,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.jobs enable row level security;
create index if not exists jobs_specialty_status_idx on public.jobs (specialty, status);

-- updated_at trigger
DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.touch_updated_at()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $body$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $body$;
  $function$;
END
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists jobs_touch on public.jobs;
create trigger jobs_touch before update on public.jobs for each row execute function public.touch_updated_at();

-- Auto-create profile on signup
DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
    BEGIN
      INSERT INTO public.profiles (id, email, full_name, phone, specialty, city)
      VALUES (
        NEW.id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'phone',
        NEW.raw_user_meta_data->>'specialty',
        NEW.raw_user_meta_data->>'city'
      )
      ON CONFLICT (id) DO NOTHING;

      -- assign role from metadata, default to customer
      INSERT INTO public.user_roles (user_id, role)
      VALUES (
        NEW.id,
        COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'customer')
      )
      ON CONFLICT DO NOTHING;
      RETURN NEW;
    END;
    $body$;
  $function$;
END
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- RLS Policies
-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
drop policy if exists "profiles_select_technicians_public" on public.profiles;
create policy "profiles_select_technicians_public" on public.profiles for select using (public.has_role(id, 'technician'));
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);

-- user_roles
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select using (auth.uid() = user_id);

-- otp_codes: locked down; only edge functions (service role) access these
-- (no policies = no client access)

-- jobs
drop policy if exists "jobs_select_customer_own" on public.jobs;
create policy "jobs_select_customer_own" on public.jobs for select using (auth.uid() = customer_id);
drop policy if exists "jobs_select_assigned_technician" on public.jobs;
create policy "jobs_select_assigned_technician" on public.jobs for select using (auth.uid() = technician_id);
drop policy if exists "jobs_select_open_for_matching_techs" on public.jobs;
create policy "jobs_select_open_for_matching_techs" on public.jobs
  for select using (status = 'open' and public.has_role(auth.uid(), 'technician'));
drop policy if exists "jobs_insert_customer" on public.jobs;
create policy "jobs_insert_customer" on public.jobs
  for insert with check (auth.uid() = customer_id and public.has_role(auth.uid(), 'customer'));
drop policy if exists "jobs_update_customer_own" on public.jobs;
create policy "jobs_update_customer_own" on public.jobs for update using (auth.uid() = customer_id);
drop policy if exists "jobs_update_assigned_or_claim" on public.jobs;
create policy "jobs_update_assigned_or_claim" on public.jobs
  for update using (public.has_role(auth.uid(), 'technician'));

-- Realtime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'jobs'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication
      WHERE pubname = 'supabase_realtime'
    ) THEN
      RAISE EXCEPTION 'Publication supabase_realtime does not exist';
    END IF;

    ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs;
  END IF;
END
$$;
