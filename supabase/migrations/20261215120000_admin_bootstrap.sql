-- Make someone an admin from a script with the server key, so nobody has to type SQL in the dashboard.
-- Only the service role can call this; the app's public and signed-in keys cannot.

create function public.bootstrap_admin(p_email text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  if p_email is null or char_length(btrim(p_email)) not between 3 and 320 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(p_email));
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.user_roles (user_id, role) values (v_user, 'admin') on conflict do nothing;
  if found then
    insert into public.audit_logs (actor_id, action, target_user_id, details)
    values (null, 'admin_bootstrapped', v_user, pg_catalog.jsonb_build_object('via', 'server key script'));
  end if;
  return v_user;
end;
$$;

revoke all on function public.bootstrap_admin(text) from public, anon, authenticated;
grant execute on function public.bootstrap_admin(text) to service_role;
