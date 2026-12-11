-- RoofCore CRM initial multi-tenant schema.
-- Run in a new Supabase project. Review policies before production.

create extension if not exists pgcrypto;
create extension if not exists postgis;

create type public.member_role as enum ('owner','admin','manager','supervisor','worker');
create type public.job_status as enum
  ('new','quoted','approved','scheduled','in_progress','on_hold','completed','invoiced','cancelled');
create type public.document_kind as enum
  ('plan','drawing','survey','rams','risk_assessment','contract','inspection','photo','other');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  country_code char(2) not null default 'GB',
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table public.company_memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'worker',
  employee_number text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id, user_id),
  unique(company_id, employee_number)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  customer_type text not null default 'business',
  email text,
  phone text,
  billing_address jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  unique(company_id, id)
);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_id uuid,
  building_ref text not null,
  name text not null,
  address jsonb not null default '{}'::jsonb,
  location geography(point, 4326),
  roof_type text,
  roof_area_m2 numeric(12,2),
  roof_details jsonb not null default '{}'::jsonb,
  site_instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, building_ref),
  unique(company_id, id),
  foreign key(company_id, customer_id) references public.customers(company_id, id)
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  building_id uuid not null,
  customer_id uuid,
  job_number text not null,
  title text not null,
  description text,
  status public.job_status not null default 'new',
  scheduled_start date,
  scheduled_end date,
  actual_start timestamptz,
  actual_end timestamptz,
  budget_amount numeric(14,2),
  currency char(3) not null default 'GBP',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, job_number),
  unique(company_id, id),
  foreign key(company_id, building_id) references public.buildings(company_id, id),
  foreign key(company_id, customer_id) references public.customers(company_id, id)
);

create table public.job_assignments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid references auth.users(id),
  assigned_at timestamptz not null default now(),
  unique(job_id, user_id),
  foreign key(company_id, job_id) references public.jobs(company_id, id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  building_id uuid,
  job_id uuid,
  uploaded_by uuid references auth.users(id),
  kind public.document_kind not null default 'other',
  filename text not null,
  storage_path text not null,
  mime_type text,
  file_size_bytes bigint,
  captured_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (building_id is not null or job_id is not null),
  foreign key(company_id, building_id) references public.buildings(company_id, id),
  foreign key(company_id, job_id) references public.jobs(company_id, id)
);

create table public.geofences (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  building_id uuid not null,
  name text not null,
  boundary geography(polygon, 4326) not null,
  radius_m integer,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key(company_id, building_id) references public.buildings(company_id, id)
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  job_id uuid not null,
  user_id uuid not null references auth.users(id),
  clock_in timestamptz not null,
  clock_out timestamptz,
  break_minutes integer not null default 0 check (break_minutes >= 0),
  clock_in_location geography(point,4326),
  clock_out_location geography(point,4326),
  source text not null default 'manual',
  approval_status text not null default 'pending'
    check (approval_status in ('pending','approved','rejected')),
  approved_by uuid references auth.users(id),
  notes text,
  created_at timestamptz not null default now(),
  check (clock_out is null or clock_out >= clock_in),
  foreign key(company_id, job_id) references public.jobs(company_id, id)
);

create table public.external_integrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null,
  external_account_id text,
  connected_by uuid references auth.users(id),
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique(company_id, provider)
);

create table public.external_project_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null,
  building_id uuid,
  job_id uuid,
  external_project_id text not null,
  last_synced_at timestamptz,
  sync_cursor text,
  metadata jsonb not null default '{}'::jsonb,
  foreign key(company_id, building_id) references public.buildings(company_id, id),
  foreign key(company_id, job_id) references public.jobs(company_id, id),
  check (building_id is not null or job_id is not null),
  unique(company_id, provider, external_project_id)
);

create index buildings_location_gix on public.buildings using gist(location);
create index geofences_boundary_gix on public.geofences using gist(boundary);
create index jobs_company_status_idx on public.jobs(company_id, status);
create index jobs_building_idx on public.jobs(building_id);
create index assignments_user_idx on public.job_assignments(user_id, job_id);
create index time_entries_user_clock_idx on public.time_entries(user_id, clock_in desc);
create index documents_job_idx on public.documents(job_id);
create index documents_building_idx on public.documents(building_id);

-- Membership helper. SECURITY DEFINER avoids recursive membership RLS checks.
create or replace function public.is_company_member(target_company uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id = target_company
      and m.user_id = auth.uid()
      and m.active = true
  );
$$;

create or replace function public.has_company_role(target_company uuid, allowed public.member_role[])
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id = target_company
      and m.user_id = auth.uid()
      and m.active = true
      and m.role = any(allowed)
  );
$$;

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.company_memberships enable row level security;
alter table public.customers enable row level security;
alter table public.buildings enable row level security;
alter table public.jobs enable row level security;
alter table public.job_assignments enable row level security;
alter table public.documents enable row level security;
alter table public.geofences enable row level security;
alter table public.time_entries enable row level security;
alter table public.external_integrations enable row level security;
alter table public.external_project_links enable row level security;

create policy "members read own companies" on public.companies
for select using (public.is_company_member(id));

create policy "users read own profile" on public.profiles
for select using (id = auth.uid());
create policy "users update own profile" on public.profiles
for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members read memberships" on public.company_memberships
for select using (public.is_company_member(company_id));
create policy "admins manage memberships" on public.company_memberships
for all using (public.has_company_role(company_id, array['owner','admin']::public.member_role[]))
with check (public.has_company_role(company_id, array['owner','admin']::public.member_role[]));

-- Initial tenant-scoped CRUD policies. Fine-grained role/assignment policies
-- should be tightened before enabling worker-facing production access.
do $$
declare t text;
begin
  foreach t in array array[
    'customers','buildings','jobs','job_assignments','documents',
    'geofences','time_entries','external_integrations','external_project_links'
  ] loop
    execute format('create policy %I on public.%I for select using (public.is_company_member(company_id))',
      t || '_tenant_select', t);
    execute format('create policy %I on public.%I for insert with check (public.has_company_role(company_id, array[''owner'',''admin'',''manager'',''supervisor'']::public.member_role[]))',
      t || '_tenant_insert', t);
    execute format('create policy %I on public.%I for update using (public.has_company_role(company_id, array[''owner'',''admin'',''manager'',''supervisor'']::public.member_role[])) with check (public.has_company_role(company_id, array[''owner'',''admin'',''manager'',''supervisor'']::public.member_role[]))',
      t || '_tenant_update', t);
    execute format('create policy %I on public.%I for delete using (public.has_company_role(company_id, array[''owner'',''admin'']::public.member_role[]))',
      t || '_tenant_delete', t);
  end loop;
end $$;

-- Workers may read assigned jobs; assignment policy is additionally tenant scoped.
create policy "workers read assigned jobs" on public.jobs
for select using (
  public.is_company_member(company_id) and exists (
    select 1 from public.job_assignments a
    where a.job_id = jobs.id and a.user_id = auth.uid()
  )
);

-- Profile rows are created by a trusted auth trigger/server workflow.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();
