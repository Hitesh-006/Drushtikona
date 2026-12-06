-- Phase 10: road-stretch analysis.
--
-- Each report can carry the name of the road it is on (from the address lookup the report form already makes,
-- correctable by the reporter and by moderators). Reports on the same-named road that lie within 250 m of each
-- other form a "stretch" (density-based clustering, DBSCAN). For each stretch we count reports, open problems,
-- fixes, and repairs that did not last: a fix followed by a new report on the same stretch within a year.
-- Nothing here changes how reports are submitted, reviewed or linked as recurrences.

-- Same road, different spelling: "5th Main Rd." and "5th main road" share one key.
create function private.road_key(p_name text)
returns text
language sql immutable parallel safe set search_path = ''
as $$
  select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           regexp_replace(lower(coalesce(p_name, '')), '[^[:alnum:]]+', ' ', 'g'),
           '\mrd\M', 'road', 'g'),
           '\mst\M', 'street', 'g'),
           '\mmn\M', 'main', 'g'),
           '\mln\M', 'lane', 'g'),
           '\m(ave|av)\M', 'avenue', 'g'),
           '\s+', ' ', 'g')), '')
$$;

alter table public.issues add column road_name text
  check (road_name is null or (char_length(road_name) between 2 and 120 and road_name = btrim(road_name)));
alter table public.issues add column road_key text generated always as (private.road_key(road_name)) stored;
create index issues_road_idx on public.issues (road_key) where road_key is not null;

-- Stretches: reports on one road within this many metres of the next one.
create function private.stretch_eps() returns double precision language sql immutable as $$ select 250::double precision $$;
-- A fix that is followed by a new report on the stretch within this many days did not last.
create function private.repair_window() returns interval language sql immutable as $$ select interval '365 days' $$;

-- Public reports with a road, grouped into stretches. p_area: a ward or district id (null: no area filter).
-- p_near / p_radius_m: only reports within this distance (used for a single issue's road).
create function private.stretch_members(p_area uuid, p_near extensions.geography, p_radius_m integer)
returns table (
  stretch text, road_key text, id uuid, road_name text, title text, category public.issue_category,
  status public.issue_status, created_at timestamptz, resolved_at timestamptz, recurrence_of uuid,
  lat double precision, lng double precision, x double precision, y double precision
)
language sql stable security definer set search_path = ''
as $$
  with pts as (
    select i.id, i.road_key, i.road_name, i.title, i.category, i.status, i.created_at, i.resolved_at, i.recurrence_of,
           extensions.st_y(i.location::extensions.geometry) as lat, extensions.st_x(i.location::extensions.geometry) as lng
    from public.issues i
    where private.is_public_status(i.status) and i.road_key is not null
      and (p_area is null or i.ward_id = p_area or i.district_id = p_area)
      and (p_near is null or extensions.st_dwithin(i.location, p_near, p_radius_m))
  ),
  -- Metres on a local flat projection: accurate to well under 1 % across a city.
  flat as (
    select p.*, p.lng * 111320 * cos(radians(avg(p.lat) over ())) as x, p.lat * 110574 as y from pts p
  ),
  clustered as (
    select f.*, extensions.st_clusterdbscan(extensions.st_makepoint(f.x, f.y), private.stretch_eps(), 1)
             over (partition by f.road_key) as c
    from flat f
  )
  select c.road_key || '#' || c.c, c.road_key, c.id, c.road_name, c.title, c.category, c.status, c.created_at,
         c.resolved_at, c.recurrence_of, c.lat, c.lng, c.x, c.y
  from clustered c
$$;

-- One row per stretch with at least two reports.
create function private.stretch_summary(p_area uuid, p_near extensions.geography, p_radius_m integer)
returns table (
  stretch text, road_name text, reports integer, open_now integer, fixed integer, recurrences integer,
  repairs_failed integer, span_m integer, first_report timestamptz, last_report timestamptz,
  lat double precision, lng double precision, issues jsonb
)
language sql stable security definer set search_path = ''
as $$
  with m as (select * from private.stretch_members(p_area, p_near, p_radius_m)),
  failed as (
    select r.stretch, count(*)::int as n
    from m r
    where r.status = 'RESOLVED' and r.resolved_at is not null
      and exists (select 1 from m n where n.stretch = r.stretch and n.id <> r.id
                    and n.created_at > r.resolved_at and n.created_at <= r.resolved_at + private.repair_window())
    group by r.stretch
  )
  select m.stretch,
         -- The name most reports use; on a tie, the one used first.
         (select n.road_name from m n where n.stretch = m.stretch
          group by n.road_name order by count(*) desc, min(n.created_at) limit 1),
         count(*)::int,
         count(*) filter (where m.status <> 'RESOLVED')::int,
         count(*) filter (where m.status = 'RESOLVED')::int,
         count(*) filter (where m.recurrence_of is not null)::int,
         coalesce(max(failed.n), 0)::int,
         round(sqrt(power(max(m.x) - min(m.x), 2) + power(max(m.y) - min(m.y), 2)))::int,
         min(m.created_at), max(m.created_at),
         avg(m.lat), avg(m.lng),
         (select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'category', x.category, 'status', x.status,
                                              'created_at', x.created_at, 'resolved_at', x.resolved_at)
                           order by x.created_at desc)
          from (select * from m m2 where m2.stretch = m.stretch order by m2.created_at desc limit 20) x)
  from m
  left join failed on failed.stretch = m.stretch
  group by m.stretch
  having count(*) >= 2
$$;

-- Roads of a ward or district, the ones whose repairs keep failing first.
create function public.area_roads(p_kind text, p_code text)
returns table (
  stretch text, road_name text, reports integer, open_now integer, fixed integer, recurrences integer,
  repairs_failed integer, span_m integer, first_report timestamptz, last_report timestamptz,
  lat double precision, lng double precision, issues jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_kind is null or p_kind not in ('ward', 'district') or p_code is null or char_length(p_code) > 40 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_kind = 'ward' then
    select w.id into v_id from public.wards w where w.code = p_code;
  else
    select d.id into v_id from public.districts d where d.code = p_code;
  end if;
  if v_id is null then
    return;
  end if;
  return query
    select s.* from private.stretch_summary(v_id, null, null) s
    order by s.repairs_failed desc, s.open_now desc, s.reports desc, s.road_name
    limit 50;
end;
$$;

-- The stretch a public issue belongs to (reports on the same road within 3 km are considered).
create function public.issue_road(p_issue uuid)
returns table (
  road_name text, reports integer, open_now integer, fixed integer, recurrences integer, repairs_failed integer,
  span_m integer, first_report timestamptz, ward_code text, district_code text
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select i.id, i.location, i.road_name, w.code as ward_code, d.code as district_code
    from public.issues i
    left join public.wards w on w.id = i.ward_id
    left join public.districts d on d.id = i.district_id
    where i.id = p_issue and private.is_public_status(i.status) and i.road_key is not null
  ),
  mine as (
    select m.stretch from me, private.stretch_members(null, me.location, 3000) m where m.id = me.id
  )
  select coalesce(s.road_name, me.road_name), coalesce(s.reports, 1), coalesce(s.open_now, 0), coalesce(s.fixed, 0),
         coalesce(s.recurrences, 0), coalesce(s.repairs_failed, 0), coalesce(s.span_m, 0), s.first_report,
         me.ward_code, me.district_code
  from me
  left join mine on true
  left join lateral (select * from private.stretch_summary(null, me.location, 3000) x where x.stretch = mine.stretch) s on true
$$;

-- The reporter names the road of their own report while it waits for review (the form fills it in).
create function public.set_my_report_road(p_issue uuid, p_road text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_road text := nullif(btrim(coalesce(p_road, ''), E' \t\r\n\f'), '');
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_road is not null and (char_length(v_road) not between 2 and 120 or private.road_key(v_road) is null) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  update public.issues set road_name = v_road
  where id = p_issue and reporter_id = auth.uid() and status = 'PENDING_REVIEW';
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Moderators correct or add the road of any report (for example, reports sent before roads were recorded).
create function public.set_issue_road(p_issue uuid, p_road text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_road text := nullif(btrim(coalesce(p_road, ''), E' \t\r\n\f'), '');
  v_old text;
begin
  if v_uid is null or not private.is_moderator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_road is not null and (char_length(v_road) not between 2 and 120 or private.road_key(v_road) is null) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select road_name into v_old from public.issues where id = p_issue for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.issues set road_name = v_road where id = p_issue;
  insert into public.audit_logs (actor_id, action, details)
  values (v_uid, 'issue_road_set', pg_catalog.jsonb_build_object('issue_id', p_issue, 'from', v_old, 'to', v_road));
end;
$$;

-- Internal helpers are not callable from the API. road_key stays available to the server key, which may write rows.
revoke execute on function
  private.road_key(text), private.stretch_eps(), private.repair_window(), private.stretch_members(uuid, extensions.geography, integer),
  private.stretch_summary(uuid, extensions.geography, integer)
  from public;
revoke all on function
  public.area_roads(text, text), public.issue_road(uuid), public.set_my_report_road(uuid, text), public.set_issue_road(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.road_key(text) to service_role;
grant execute on function public.area_roads(text, text), public.issue_road(uuid) to anon, authenticated;
grant execute on function public.set_my_report_road(uuid, text), public.set_issue_road(uuid, text) to authenticated;
