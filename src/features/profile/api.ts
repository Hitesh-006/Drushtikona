import { homeLabel, type Place } from '@/features/geo/geoapify'
import { requireSupabase } from '@/lib/supabase'

export async function getProfile(userId: string) {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('display_name, home_locality_text, home_lat, home_lng, home_place_ref')
    .eq('id', userId)
    .single()
  if (error) throw error
  return data
}

const noPoint = { home_place_ref: null, home_lat: null, home_lng: null, home_city: null, home_country_code: null }

/** A typed locality replaces the chosen place, so the name and the point on the map never disagree. */
export async function updateProfile(
  userId: string,
  input: { displayName: string; localityText?: string },
) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({
      display_name: input.displayName,
      ...(input.localityText !== undefined && { home_locality_text: input.localityText, ...noPoint }),
    })
    .eq('id', userId)
    .select('id')
    .single()
  if (error) throw error
}

export async function saveHomePlace(userId: string, place: Place) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({
      home_locality_text: homeLabel(place),
      home_place_ref: place.id,
      home_lat: place.lat,
      home_lng: place.lng,
      home_city: place.city,
      home_country_code: place.countryCode,
    })
    .eq('id', userId)
    .select('id')
    .single()
  if (error) throw error
}

export async function clearHomePlace(userId: string) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ home_locality_text: null, ...noPoint })
    .eq('id', userId)
    .select('id')
    .single()
  if (error) throw error
}

export async function getRoles(userId: string) {
  const { data, error } = await requireSupabase()
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
  if (error) throw error
  return data.map((row) => row.role)
}
