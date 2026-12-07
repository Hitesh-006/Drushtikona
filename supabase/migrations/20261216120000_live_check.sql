-- Hourly outside check: the smoke test, run by GitHub Actions, records each result so the status page can show
-- an uptime history. Only the server key can record a run; visitors see counts only.

alter table public.job_runs drop constraint job_runs_job_check;
alter table public.job_runs add constraint job_runs_job_check check (job in ('photo_cleanup', 'live_check'));

-- The return type changes, so the function is dropped and created again (grants are given again below).
drop function public.system_status();
create function public.system_status()
returns table (
  server_time timestamptz,
  published_total integer, published_7d integer, resolved_30d integer,
  pending_now integer, oldest_pending_hours numeric, median_review_hours_30d numeric,
  cleanup_last_run timestamptz, cleanup_last_ok boolean, cleanup_last_success timestamptz,
  live_last_run timestamptz, live_last_ok boolean, live_runs_7d integer, live_ok_7d integer
)
language sql stable security definer set search_path = ''
as $$
  select
    now(),
    (select count(*)::int from public.issues i where private.is_public_status(i.status)),
    (select count(*)::int from public.issues i
      where private.is_public_status(i.status) and coalesce(i.reviewed_at, i.created_at) > now() - interval '7 days'),
    (select count(*)::int from public.issues i where i.status = 'RESOLVED' and i.resolved_at > now() - interval '30 days'),
    (select count(*)::int from public.issues i where i.status = 'PENDING_REVIEW'),
    (select round((extract(epoch from now() - min(i.created_at)) / 3600)::numeric, 1)
       from public.issues i where i.status = 'PENDING_REVIEW'),
    (select round((percentile_cont(0.5) within group (order by extract(epoch from i.reviewed_at - i.created_at) / 3600))::numeric, 1)
       from public.issues i where i.reviewed_at is not null and i.reviewed_at > now() - interval '30 days'),
    (select max(r.ran_at) from public.job_runs r where r.job = 'photo_cleanup'),
    (select r.ok from public.job_runs r where r.job = 'photo_cleanup' order by r.ran_at desc, r.id desc limit 1),
    (select max(r.ran_at) from public.job_runs r where r.job = 'photo_cleanup' and r.ok),
    (select max(r.ran_at) from public.job_runs r where r.job = 'live_check'),
    (select r.ok from public.job_runs r where r.job = 'live_check' order by r.ran_at desc, r.id desc limit 1),
    (select count(*)::int from public.job_runs r where r.job = 'live_check' and r.ran_at > now() - interval '7 days'),
    (select count(*)::int from public.job_runs r where r.job = 'live_check' and r.ok and r.ran_at > now() - interval '7 days')
$$;

revoke all on function public.system_status() from public, anon, authenticated, service_role;
grant execute on function public.system_status() to anon, authenticated;
