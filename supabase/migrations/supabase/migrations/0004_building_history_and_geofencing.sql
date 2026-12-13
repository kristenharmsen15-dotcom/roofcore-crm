
-- RoofCore CRM
-- Migration 0004: Building History and Geofencing

-- =========================================================
-- 1. BUILDING GEOFENCES
-- =========================================================

create table public.building_geofences (
  id uuid primary key default gen_random_uuid(),

  company_id uuid not null,
  building_id uuid not null,

  center_latitude numeric(10,7) not null,
  center_longitude numeric(10,7) not null,
  radius_meters integer not null default 150,

  enabled boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint building_geofences_building_fk
    foreign key (company_id, building_id)
    references public.buildings(company_id, id)
    on delete cascade,

  constraint building_geofences_one_per_building
    unique (company_id, building_id),

  constraint building_geofences_latitude_valid
    check (center_latitude between -90 and 90),

  constraint building_geofences_longitude_valid
    check (center_longitude between -180 and 180),

  constraint building_geofences_radius_valid
    check (radius_meters between 20 and 2000)
);

create index building_geofences_company_idx
  on public.building_geofences(company_id);


-- =========================================================
-- 2. EMPLOYEE WORK SESSIONS
-- =========================================================

create table public.work_sessions (
      constraint work_sessions_company_id_id_unique
    unique (company_id, id),
    job_id uuid not null,
  id uuid primary key default gen_random_uuid(),

  company_id uuid not null,
  building_id uuid not null,
  membership_id uuid not null,

  started_at timestamptz not null default now(),
  ended_at timestamptz,

  start_latitude numeric(10,7),
  start_longitude numeric(10,7),
  end_latitude numeric(10,7),
  end_longitude numeric(10,7),

  created_at timestamptz not null default now(),

  constraint work_sessions_building_fk
    foreign key (company_id, building_id)
    constraint work_sessions_company_job_fk
  foreign key (company_id, job_id)
  references public.jobs (company_id, id),
    references public.buildings(company_id, id)
    on delete restrict,

  constraint work_sessions_membership_fk
    foreign key (company_id, membership_id)
    references public.company_memberships(company_id, id)
    on delete restrict,

  constraint work_sessions_valid_dates
    check (ended_at is null or ended_at >= started_at),

  constraint work_sessions_start_latitude_valid
    check (start_latitude is null or start_latitude between -90 and 90),

  constraint work_sessions_start_longitude_valid
    check (start_longitude is null or start_longitude between -180 and 180),

  constraint work_sessions_end_latitude_valid
    check (end_latitude is null or end_latitude between -90 and 90),

  constraint work_sessions_end_longitude_valid
    check (end_longitude is null or end_longitude between -180 and 180)
);

-- Prevent an employee from having multiple active sessions
-- at the same company.
create unique index work_sessions_one_active_per_employee
  on public.work_sessions(company_id, membership_id)
  where ended_at is null;

create index work_sessions_company_building_started_idx
  on public.work_sessions(company_id, building_id, started_at desc);

create index work_sessions_company_membership_started_idx
  on public.work_sessions(company_id, membership_id, started_at desc);


-- =========================================================
-- 3. GPS LOCATION HISTORY
-- =========================================================

create table public.work_session_locations (
  id uuid primary key default gen_random_uuid(),

  company_id uuid not null,
  work_session_id uuid not null,

  latitude numeric(10,7) not null,
  longitude numeric(10,7) not null,

  accuracy_meters numeric(8,2),
  captured_at timestamptz not null,
  recorded_at timestamptz not null default now(),

  constraint work_session_locations_session_fk
    foreign key (company_id, work_session_id)
    references public.work_sessions(company_id, id)
    on delete cascade,

  constraint work_session_locations_latitude_valid
    check (latitude between -90 and 90),

  constraint work_session_locations_longitude_valid
    check (longitude between -180 and 180),

  constraint work_session_locations_accuracy_valid
    check (accuracy_meters is null or accuracy_meters >= 0)
);

create index work_session_locations_session_time_idx
  on public.work_session_locations(company_id, work_session_id, captured_at);

create index work_session_locations_company_recorded_idx
  on public.work_session_locations(company_id, recorded_at desc);


-- =========================================================
-- 4. PREVENT WORK SESSION IDENTITY CHANGES
-- =========================================================

create or replace function public.protect_work_session_identity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.ended_at is not null then
    raise exception 'This work session has already ended.';
  end if;

  if new.company_id is distinct from old.company_id
    or new.building_id is distinct from old.building_id
    or new.membership_id is distinct from old.membership_id
    or new.started_at is distinct from old.started_at
    or new.start_latitude is distinct from old.start_latitude
    or new.start_longitude is distinct from old.start_longitude
  then
    raise exception 'Work session identity and start details cannot be changed.';
  end if;

  if new.ended_at is null then
    raise exception 'An update must end the work session.';
  end if;

  return new;
end;
$$;

create trigger protect_work_session_identity_trigger
before update on public.work_sessions
for each row
execute function public.protect_work_session_identity();


-- =========================================================
-- 5. ENABLE ROW LEVEL SECURITY
-- =========================================================

alter table public.building_geofences enable row level security;
alter table public.work_sessions enable row level security;
alter table public.work_session_locations enable row level security;


-- =========================================================
-- 6. TABLE PERMISSIONS
-- =========================================================

grant select, insert, update
on public.building_geofences
to authenticated;

grant select, insert, update
on public.work_sessions
to authenticated;

grant select, insert
on public.work_session_locations
to authenticated;

revoke delete
on public.building_geofences,
   public.work_sessions,
   public.work_session_locations
from authenticated, anon;


-- =========================================================
-- 7. GEOFENCE POLICIES
-- =========================================================

create policy "Company members can view building geofences"
on public.building_geofences
for select
using (
  public.is_company_member(company_id)
);

create policy "Company managers can create building geofences"
on public.building_geofences
for insert
with check (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_geofences.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
);

create policy "Company managers can update building geofences"
on public.building_geofences
for update
using (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_geofences.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
)
with check (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_geofences.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
);


-- =========================================================
-- 8. WORK SESSION POLICIES
-- =========================================================

-- Employees can view their own sessions.
-- Managers can view sessions belonging to their company.

create policy "Employees and managers can view work sessions"
on public.work_sessions
for select
using (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.id = work_sessions.membership_id
      and cm.user_id = auth.uid()
      and cm.active = true
  )
  or exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
);

-- Employees can clock in using their own active membership.

create policy "Employees can start their own work sessions"
on public.work_sessions
for insert
with check (
  ended_at is null
  and exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.id = work_sessions.membership_id
      and cm.user_id = auth.uid()
      and cm.active = true
  )
);

-- Employees can only end their own active sessions.
-- The trigger above prevents changes to session identity.

create policy "Employees can end their own work sessions"
on public.work_sessions
for update
using (
  ended_at is null
  and exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.id = work_sessions.membership_id
      and cm.user_id = auth.uid()
      and cm.active = true
  )
)
with check (
  ended_at is not null
  and exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.id = work_sessions.membership_id
      and cm.user_id = auth.uid()
      and cm.active = true
  )
);


-- =========================================================
-- 9. GPS LOCATION POLICIES
-- =========================================================

-- Employees can record locations only against their own
-- active work sessions.

create policy "Employees can record locations during their sessions"
on public.work_session_locations
for insert
with check (
  exists (
    select 1
    from public.work_sessions ws
    join public.company_memberships cm
      on cm.company_id = ws.company_id
      and cm.id = ws.membership_id
    where ws.company_id = work_session_locations.company_id
      and ws.id = work_session_locations.work_session_id
      and ws.ended_at is null
      and cm.user_id = auth.uid()
      and cm.active = true
  )
);

-- Employees can view their own GPS history.
-- Managers can view GPS history for their company.

create policy "Employees and managers can view GPS history"
on public.work_session_locations
for select
using (
  exists (
    select 1
    from public.work_sessions ws
    join public.company_memberships cm
      on cm.company_id = ws.company_id
      and cm.id = ws.membership_id
    where ws.company_id = work_session_locations.company_id
      and ws.id = work_session_locations.work_session_id
      and cm.user_id = auth.uid()
      and cm.active = true
  )
  or exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_session_locations.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
);
