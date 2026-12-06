import { z } from 'zod'
import { PILOT_CENTER, SEARCH_COUNTRY } from '@/lib/config'

export type Place = {
  id: string
  /** Full text shown in the search box. */
  label: string
  /** Short name, e.g. the neighbourhood. */
  name: string
  city: string | null
  state: string | null
  countryCode: string
  lat: number
  lng: number
}

export class GeoSearchError extends Error {
  readonly kind: 'key' | 'quota' | 'network' | 'response'
  constructor(kind: 'key' | 'quota' | 'network' | 'response') {
    super(kind)
    this.kind = kind
  }
}

const optionalText = z.string().trim().min(1).max(100).optional().catch(undefined)

const resultSchema = z.object({
  place_id: z.string().min(1).max(200),
  formatted: z.string().trim().min(1).max(300),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  country_code: z.string().length(2),
  name: optionalText,
  suburb: optionalText,
  district: optionalText,
  city: optionalText,
  state: optionalText,
})

export function toPlace(raw: unknown): Place | null {
  const parsed = resultSchema.safeParse(raw)
  if (!parsed.success) return null
  const r = parsed.data
  return {
    id: r.place_id,
    label: r.formatted,
    name: r.name ?? r.suburb ?? r.district ?? r.city ?? r.formatted.split(',')[0]!.trim(),
    city: r.city ?? null,
    state: r.state ?? null,
    countryCode: r.country_code.toUpperCase(),
    lat: r.lat,
    lng: r.lon,
  }
}

/** Short, trimmed text for the profile (the database allows 2 to 100 characters). */
export function homeLabel(place: Place): string {
  const parts = [place.name, place.city].filter((part, i, all) => part && all.indexOf(part) === i)
  const label = parts.join(', ').slice(0, 100).trim()
  return label.length >= 2 ? label : place.label.slice(0, 100).trim()
}

type Options = {
  apiKey: string
  signal?: AbortSignal
  fetcher?: typeof fetch
  country?: string
  near?: { lat: number; lng: number }
}

/** Geoapify address autocomplete. Invalid results are dropped rather than trusted. */
export async function searchPlaces(text: string, options: Options): Promise<Place[]> {
  const { apiKey, signal, fetcher = fetch, country = SEARCH_COUNTRY, near = PILOT_CENTER } = options
  const url = new URL('https://api.geoapify.com/v1/geocode/autocomplete')
  url.search = new URLSearchParams({
    text,
    format: 'json',
    limit: '6',
    lang: 'en',
    filter: `countrycode:${country}`,
    bias: `proximity:${near.lng},${near.lat}`,
    apiKey,
  }).toString()

  let response: Response
  try {
    response = await fetcher(url, { signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new GeoSearchError('network')
  }
  if (response.status === 401 || response.status === 403) throw new GeoSearchError('key')
  if (response.status === 429) throw new GeoSearchError('quota')
  if (!response.ok) throw new GeoSearchError('response')

  const body: unknown = await response.json().catch(() => null)
  const results = (body as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) throw new GeoSearchError('response')
  return results.map(toPlace).filter((place): place is Place => place !== null)
}

/** Translation keys for each failure. */
export const searchErrorKey: Record<GeoSearchError['kind'], string> = {
  key: 'geo.keyRefused',
  quota: 'geo.quota',
  network: 'geo.network',
  response: 'geo.response',
}

/** Nearest address for a map pin, used to suggest the landmark note. Returns null on any failure. */
/** The nearest address (for the landmark note) and the road it is on, from one lookup. */
export async function reverseLookup(
  lat: number,
  lng: number,
  options: Omit<Options, 'country' | 'near'>,
): Promise<{ label: string | null; street: string | null }> {
  const { apiKey, signal, fetcher = fetch } = options
  const url = new URL('https://api.geoapify.com/v1/geocode/reverse')
  url.search = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'json', lang: 'en', limit: '1', apiKey }).toString()
  try {
    const response = await fetcher(url, { signal })
    if (!response.ok) return { label: null, street: null }
    const body: unknown = await response.json().catch(() => null)
    const first = ((body as { results?: unknown[] } | null)?.results ?? [])[0]
    const street = streetSchema.safeParse((first as { street?: unknown } | undefined)?.street)
    const place = toPlace(first)
    // Drop the country and postcode: the note is for people nearby.
    const text = place
      ? place.label.split(',').map((p) => p.trim()).filter((p) => p && !/^\d{6}$/.test(p) && p !== 'India').slice(0, 4).join(', ')
      : ''
    return { label: text.length >= 2 ? text.slice(0, 200) : null, street: street.success ? street.data : null }
  } catch {
    return { label: null, street: null }
  }
}

const streetSchema = z.string().trim().min(2).max(120)

export async function reverseGeocode(lat: number, lng: number, options: Omit<Options, 'country' | 'near'>): Promise<string | null> {
  return (await reverseLookup(lat, lng, options)).label
}
