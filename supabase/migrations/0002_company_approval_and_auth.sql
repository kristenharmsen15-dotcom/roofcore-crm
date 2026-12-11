-- Company onboarding with platform-admin approval.
-- A user can create an account and submit an application, but receives no
-- company membership (and therefore no tenant data access) until approved.

create type public.application_status as enum ('pending','approved','rejected');

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.company_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  requested_slug text not null,
  contact_name text not null,
  contact_email text not null,
  contact_phone text,
  country_code char(2) not null default 'GB',
  status public.application_status not null default 'pending',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_notes text,
  approved_company_id uuid references public.companies(id),
  created_at timestamptz not null default now(),
  unique(applicant_user_id)
);

create index company_applications_status_created_idx
  on public.company_applications(status, created_at desc);

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid()
  );
$$;

alter table public.platform_admins enable row level security;
alter table public.company_applications enable row level security;

create policy "platform admins read platform admin list"
on public.platform_admins for select
using (public.is_platform_admin());

create policy "applicants read own application"
on public.company_applications for select
using (applicant_user_id = auth.uid() or public.is_platform_admin());

create policy "authenticated users submit own application"
on public.company_applications for insert
with check (
  applicant_user_id = auth.uid()
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and approved_company_id is null
);

create policy "platform admins review applications"
on public.company_applications for update
using (public.is_platform_admin())
with check (public.is_platform_admin());

-- Approval is performed in one transaction. The first membership is owner.
create or replace function public.approve_company_application(
  application_id uuid,
  company_slug text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  app public.company_applications%rowtype;
  new_company_id uuid;
  final_slug text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform administrators can approve company applications';
  end if;

  select * into app
  from public.company_applications
  where id = application_id
  for update;

  if not found then
    raise exception 'Application not found';
  end if;

  if app.status <> 'pending' then
    raise exception 'Only pending applications can be approved';
  end if;

  final_slug := coalesce(nullif(company_slug, ''), app.requested_slug);

  insert into public.companies(name, slug, country_code)
  values (app.company_name, final_slug, app.country_code)
  returning id into new_company_id;

  insert into public.company_memberships(company_id, user_id, role, active)
  values (new_company_id, app.applicant_user_id, 'owner', true);

  update public.company_applications
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      approved_company_id = new_company_id
  where id = application_id;

  return new_company_id;
end;
$$;

create or replace function public.reject_company_application(
  application_id uuid,
  notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only platform administrators can reject company applications';
  end if;

  update public.company_applications
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_notes = notes
  where id = application_id and status = 'pending';

  if not found then
    raise exception 'Pending application not found';
  end if;
end;
$$;

revoke all on function public.approve_company_application(uuid, text) from public;
revoke all on function public.reject_company_application(uuid, text) from public;
grant execute on function public.approve_company_application(uuid, text) to authenticated;
grant execute on function public.reject_company_application(uuid, text) to authenticated;

-- Platform admins can create/manage company records through the platform console.
create policy "platform admins manage companies"
on public.companies for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

-- A pending applicant can read their profile but cannot see company data until
-- approval creates an active membership.
