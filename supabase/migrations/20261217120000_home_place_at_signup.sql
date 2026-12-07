-- Home place chosen from search results at registration. The account is created only after the email is confirmed,
-- so the chosen place travels in the sign-up details and is copied into the profile here.
--
-- Sign-up details are user-controlled: every value is checked, and anything malformed is dropped (never an error,
-- so a bad value cannot block registration). The same person could set these columns on their own profile anyway;
-- nothing here is trusted for anything else. Roles are still never taken from sign-up details.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  blank constant text := E' \t\r\n\f';
  meta constant jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name_in text := btrim(left(btrim(coalesce(meta ->> 'display_name', ''), blank), 50), blank);
  place_in text := btrim(left(btrim(coalesce(meta ->> 'home_locality_text', ''), blank), 100), blank);
  ref_in text := btrim(coalesce(meta ->> 'home_place_ref', ''), blank);
  city_in text := btrim(left(btrim(coalesce(meta ->> 'home_city', ''), blank), 100), blank);
  country_in text := coalesce(meta ->> 'home_country_code', '');
  lat_in double precision;
  lng_in double precision;
  has_point boolean := false;
begin
  -- Numbers only (not numeric text), within range, and only together with a place reference from the search.
  if pg_catalog.jsonb_typeof(meta -> 'home_lat') = 'number' and pg_catalog.jsonb_typeof(meta -> 'home_lng') = 'number'
     and char_length(ref_in) between 1 and 200 and char_length(place_in) >= 2 then
    lat_in := (meta ->> 'home_lat')::double precision;
    lng_in := (meta ->> 'home_lng')::double precision;
    has_point := lat_in between -90 and 90 and lng_in between -180 and 180;
  end if;

  insert into public.profiles (id, display_name, home_locality_text,
                               home_place_ref, home_lat, home_lng, home_city, home_country_code)
  values (
    new.id,
    case when char_length(name_in) >= 2 then name_in else 'Resident' end,
    case when char_length(place_in) >= 2 then place_in end,
    case when has_point then ref_in end,
    case when has_point then lat_in end,
    case when has_point then lng_in end,
    case when has_point and char_length(city_in) >= 1 then city_in end,
    case when has_point and country_in ~ '^[A-Z]{2}$' then country_in end
  );
  return new;
end;
$$;
