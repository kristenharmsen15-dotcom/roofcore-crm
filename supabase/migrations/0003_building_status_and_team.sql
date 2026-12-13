
-- RoofCore CRM
-- Migration 0003: Building status and Building Team assignments

-- 1. Add composite unique key for tenant-safe employee references.
alter table public.company_memberships
add constraint company_memberships_company_id_id_unique
unique (company_id, id);

-- 2. Building statuses.
create type public.building_status as enum (
  'prospect',
  'active',
  'on_hold',
  'completed',
  'closed'
);

alter table public.buildings
add column status public.building_status not null default 'active';

-- 3. Building Team assignment roles.
create type public.building_assignment_role as enum (
  'supervisor',
  'assistant_supervisor',
  'project_manager',
  'sales_representative',
  'worker',
  'technician',
  'other'
);

-- 4. Building Team assignments.
create table public.building_assignments (
  id uuid primary key default gen_random_uuid(),

  company_id uuid not null,
  building_id uuid not null,
  membership_id uuid not null,

  assignment_role public.building_assignment_role not null default 'worker',

  start_date date,
  end_date date,

  created_at timestamptz not null default now(),

  constraint building_assignments_building_fk
    foreign key (company_id, building_id)
    references public.buildings(company_id, id)
    on delete cascade,

  constraint building_assignments_membership_fk
    foreign key (company_id, membership_id)
    references public.company_memberships(company_id, id)
    on delete restrict,

  constraint building_assignments_valid_dates
    check (
      start_date is null
      or end_date is null
      or end_date >= start_date
    )
);

-- 5. Indexes.
create index building_assignments_company_building_idx
  on public.building_assignments(company_id, building_id);

create index building_assignments_company_membership_idx
  on public.building_assignments(company_id, membership_id);

create index buildings_company_status_idx
  on public.buildings(company_id, status);

create index buildings_company_updated_idx
  on public.buildings(company_id, updated_at desc);

-- 6. Enable Row Level Security.
alter table public.building_assignments enable row level security;

-- 7. Grant required access to authenticated users.
grant select, insert, update
on public.building_assignments
to authenticated;

revoke delete
on public.building_assignments
from authenticated, anon;

-- 8. Company members can view assignments.
create policy "Company members can view building assignments"
on public.building_assignments
for select
using (
  public.is_company_member(company_id)
);

-- 9. Managers and supervisors can create assignments.
create policy "Company managers can create building assignments"
on public.building_assignments
for insert
with check (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_assignments.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
  and exists (
    select 1
    from public.company_memberships assigned_member
    where assigned_member.company_id = building_assignments.company_id
      and assigned_member.id = building_assignments.membership_id
      and assigned_member.active = true
  )
);

-- 10. Managers and supervisors can update assignments.
create policy "Company managers can update building assignments"
on public.building_assignments
for update
using (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_assignments.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
)
with check (
  exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = building_assignments.company_id
      and cm.user_id = auth.uid()
      and cm.active = true
      and cm.role in ('owner', 'admin', 'manager', 'supervisor')
  )
  and exists (
    select 1
    from public.company_memberships assigned_member
    where assigned_member.company_id = building_assignments.company_id
      and assigned_member.id = building_assignments.membership_id
      and assigned_member.active = true
  )
);
