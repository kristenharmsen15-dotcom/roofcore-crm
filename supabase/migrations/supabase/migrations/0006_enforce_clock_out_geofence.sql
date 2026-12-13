
-- RoofCore CRM
-- Migration 0006: Enforced geofence clock-out and management overrides.

begin;

-- 1. Add clock-out audit fields.
alter table public.work_sessions
  add column if not exists end_accuracy_meters numeric,
  add column if not exists clock_out_method text,
  add column if not exists clocked_out_by uuid
    references auth.users(id) on delete set null,
  add column if not exists clock_out_override_reason text;

alter table public.work_sessions
  add constraint work_sessions_clock_out_method_check
  check (
    clock_out_method is null
    or clock_out_method in ('geofence', 'manager_override')
  );

-- 2. Replace the employee-only UPDATE policy with one combined policy.
drop policy if exists "Employees can end their own work sessions"
  on public.work_sessions;

drop policy if exists "Managers can end company work sessions"
  on public.work_sessions;

create policy "Employees and managers can end work sessions"
on public.work_sessions
for update
to public
using (
  ended_at is null
  and exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.active = true
      and (
        (
          cm.id = work_sessions.membership_id
          and cm.user_id = auth.uid()
        )
        or cm.role = any (
          array[
            'owner'::public.member_role,
            'admin'::public.member_role,
            'manager'::public.member_role,
            'supervisor'::public.member_role
          ]
        )
      )
  )
)
with check (
  ended_at is not null
  and exists (
    select 1
    from public.company_memberships cm
    where cm.company_id = work_sessions.company_id
      and cm.active = true
      and (
        (
          cm.id = work_sessions.membership_id
          and cm.user_id = auth.uid()
        )
        or cm.role = any (
          array[
            'owner'::public.member_role,
            'admin'::public.member_role,
            'manager'::public.member_role,
            'supervisor'::public.member_role
          ]
        )
      )
  )
);

-- 3. Replace the existing trigger function.
-- SECURITY DEFINER allows the function to verify memberships and geofences
-- even when ordinary users cannot directly read those records.
create or replace function public.protect_work_session_identity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_session_owner uuid;
  v_actor_role public.member_role;
  v_center_lat double precision;
  v_center_lon double precision;
  v_radius double precision;
  v_distance double precision;
  v_a double precision;
begin
  -- A completed session can never be edited again.
  if old.ended_at is not null then
    raise exception 'This work session has already ended.';
  end if;

  -- Protect session identity and clock-in details.
  if new.company_id is distinct from old.company_id
    or new.building_id is distinct from old.building_id
    or new.job_id is distinct from old.job_id
    or new.membership_id is distinct from old.membership_id
    or new.started_at is distinct from old.started_at
    or new.start_latitude is distinct from old.start_latitude
    or new.start_longitude is distinct from old.start_longitude
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Work session identity and start details cannot be changed.';
  end if;

  if new.ended_at is null or new.ended_at <= old.started_at then
    raise exception 'A valid clock-out time is required.';
  end if;

  -- Identify the employee who owns the session.
  select cm.user_id
  into v_session_owner
  from public.company_memberships cm
  where cm.id = old.membership_id
    and cm.company_id = old.company_id
    and cm.active = true;

  if v_session_owner is null then
    raise exception 'The employee membership is no longer active.';
  end if;

  -- Identify the authenticated person performing the clock-out.
  select cm.role
  into v_actor_role
  from public.company_memberships cm
  where cm.company_id = old.company_id
    and cm.user_id = auth.uid()
    and cm.active = true
  limit 1;

  if v_actor_role is null then
    raise exception 'An active company membership is required.';
  end if;

  if new.clocked_out_by is distinct from auth.uid() then
    raise exception 'The recorded clock-out user must match the authenticated user.';
  end if;

  -- MANAGEMENT OVERRIDE.
  if new.clock_out_method = 'manager_override' then

    if v_actor_role not in (
      'owner', 'admin', 'manager', 'supervisor'
    ) then
      raise exception 'Only managers and supervisors can override geofencing.';
    end if;

    if new.clock_out_override_reason is null
      or length(trim(new.clock_out_override_reason)) < 5
      or length(trim(new.clock_out_override_reason)) > 1000
    then
      raise exception 'A clock-out override reason between 5 and 1000 characters is required.';
    end if;

  -- NORMAL EMPLOYEE CLOCK-OUT.
  elsif new.clock_out_method = 'geofence' then

    if v_session_owner <> auth.uid() then
      raise exception 'You can only clock out your own session.';
    end if;

    if new.clock_out_override_reason is not null then
      raise exception 'An ordinary clock-out cannot include an override reason.';
    end if;

    if new.end_latitude is null
      or new.end_longitude is null
      or new.end_accuracy_meters is null
    then
      raise exception 'A fresh GPS location and accuracy reading are required.';
    end if;

    if new.end_latitude not between -90 and 90
      or new.end_longitude not between -180 and 180
    then
      raise exception 'The GPS coordinates are invalid.';
    end if;

    if new.end_accuracy_meters < 0
      or new.end_accuracy_meters > 50
    then
      raise exception 'GPS accuracy must be 50 metres or better to clock out.';
    end if;

    -- Retrieve the enabled building geofence.
    select
      bg.center_latitude::double precision,
      bg.center_longitude::double precision,
      bg.radius_meters::double precision
    into
      v_center_lat,
      v_center_lon,
      v_radius
    from public.building_geofences bg
    where bg.company_id = old.company_id
      and bg.building_id = old.building_id
      and bg.enabled = true;

    if not found then
      raise exception 'This building has no enabled job-site geofence. Contact your supervisor.';
    end if;

    -- Calculate distance from the saved job-site pin.
    v_a :=
      power(
        sin(radians(
          (new.end_latitude::double precision - v_center_lat) / 2
        )),
        2
      )
      +
      cos(radians(v_center_lat))
      * cos(radians(new.end_latitude::double precision))
      * power(
        sin(radians(
          (new.end_longitude::double precision - v_center_lon) / 2
        )),
        2
      );

    v_distance :=
      2 * 6371008.8
      * asin(
        sqrt(
          least(
            1::double precision,
            greatest(0::double precision, v_a)
          )
        )
      );

    if v_distance > v_radius then
      raise exception 'You are outside the job-site geofence. Move within the permitted area or contact your supervisor.';
    end if;

  else
    raise exception 'A valid clock-out method is required.';
  end if;

  return new;
end;
$function$;

commit;
