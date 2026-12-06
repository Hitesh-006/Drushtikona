import { describe, expect, it, vi } from 'vitest'
import { GeoSearchError, homeLabel, reverseGeocode, reverseLookup, searchPlaces, toPlace } from './geoapify'

const good = {
  place_id: 'abc',
  formatted: 'Jayanagar, Bengaluru, Karnataka, India',
  name: 'Jayanagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  country_code: 'in',
  lat: 12.925,
  lon: 77.593,
}
const reply = (status: number, body: unknown): typeof fetch => async () =>
  new Response(JSON.stringify(body), { status })

describe('toPlace', () => {
  it('maps a result and upper-cases the country', () => {
    expect(toPlace(good)).toMatchObject({ id: 'abc', name: 'Jayanagar', countryCode: 'IN', lng: 77.593 })
  })

  it.each([
    { ...good, lat: 200 },
    { ...good, lon: 'x' },
    { ...good, place_id: '' },
    { ...good, country_code: 'IND' },
    null,
    'text',
  ])('drops invalid result %o', (raw) => {
    expect(toPlace(raw)).toBeNull()
  })

  it('falls back to the first part of the address when there is no name', () => {
    expect(toPlace({ ...good, name: undefined })?.name).toBe('Bengaluru')
    expect(toPlace({ ...good, name: undefined, city: undefined })?.name).toBe('Jayanagar')
  })
})

describe('homeLabel', () => {
  it('joins name and city without repeating', () => {
    expect(homeLabel(toPlace(good)!)).toBe('Jayanagar, Bengaluru')
    expect(homeLabel({ ...toPlace(good)!, name: 'Bengaluru' })).toBe('Bengaluru')
  })

  it('falls back to the full label when the short name is too short', () => {
    expect(homeLabel({ ...toPlace(good)!, name: 'A', city: null })).toBe('Jayanagar, Bengaluru, Karnataka, India')
  })

  it('stays within 100 characters', () => {
    expect(homeLabel({ ...toPlace(good)!, name: 'x'.repeat(300) }).length).toBeLessThanOrEqual(100)
  })
})

describe('searchPlaces', () => {
  it('sends the key, country filter and text, and keeps only valid results', async () => {
    let requested = new URL('http://x')
    const fetcher: typeof fetch = async (input) => {
      requested = new URL(String(input))
      return new Response(JSON.stringify({ results: [good, { broken: true }] }))
    }
    const places = await searchPlaces('jayan', { apiKey: 'k1', fetcher })
    expect(places).toHaveLength(1)
    expect(requested.searchParams.get('apiKey')).toBe('k1')
    expect(requested.searchParams.get('text')).toBe('jayan')
    expect(requested.searchParams.get('filter')).toBe('countrycode:in')
  })

  it.each([
    [401, 'key'],
    [403, 'key'],
    [429, 'quota'],
    [500, 'response'],
  ])('maps HTTP %i to %s', async (status, kind) => {
    await expect(searchPlaces('abc', { apiKey: 'k', fetcher: reply(status, {}) })).rejects.toMatchObject({ kind })
  })

  it('rejects a malformed body', async () => {
    await expect(searchPlaces('abc', { apiKey: 'k', fetcher: reply(200, { results: 'no' }) })).rejects.toBeInstanceOf(
      GeoSearchError,
    )
  })

  it('reports a network failure', async () => {
    const fetcher: typeof fetch = async () => Promise.reject(new TypeError('offline'))
    await expect(searchPlaces('abc', { apiKey: 'k', fetcher })).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('reverseGeocode', () => {
  const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))
  it('suggests a short address without country or postcode', async () => {
    const fetcher = reply({ results: [{ place_id: 'r1', formatted: '9th Main Road, Jayanagar, Bengaluru, 560041, India', lat: 12.93, lon: 77.58, country_code: 'in' }] })
    expect(await reverseGeocode(12.93, 77.58, { apiKey: 'k', fetcher })).toBe('9th Main Road, Jayanagar, Bengaluru')
    const url = new URL(String((fetcher.mock.calls[0] as unknown[])[0]))
    expect(url.pathname).toBe('/v1/geocode/reverse')
    expect([url.searchParams.get('lat'), url.searchParams.get('lon')]).toEqual(['12.93', '77.58'])
  })
  it('gives nothing on errors or odd answers', async () => {
    expect(await reverseGeocode(1, 2, { apiKey: 'k', fetcher: reply({}, 429) })).toBeNull()
    expect(await reverseGeocode(1, 2, { apiKey: 'k', fetcher: reply({ results: [{ nonsense: true }] }) })).toBeNull()
    expect(await reverseGeocode(1, 2, { apiKey: 'k', fetcher: vi.fn(async () => { throw new Error('offline') }) })).toBeNull()
  })
})

describe('reverseLookup', () => {
  const reply = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }))
  it('gives the road from the same lookup as the landmark', async () => {
    const result = { place_id: 'r1', formatted: '12, 9th Main Road, Jayanagar, Bengaluru', lat: 12.93, lon: 77.58, country_code: 'in', street: ' 9th Main Road ' }
    expect(await reverseLookup(12.93, 77.58, { apiKey: 'k', fetcher: reply({ results: [result] }) })).toEqual({
      label: '12, 9th Main Road, Jayanagar, Bengaluru',
      street: '9th Main Road',
    })
  })
  it('leaves the road empty when the answer has none or an odd one', async () => {
    const base = { place_id: 'r1', formatted: 'Jayanagar, Bengaluru', lat: 12.93, lon: 77.58, country_code: 'in' }
    expect((await reverseLookup(1, 2, { apiKey: 'k', fetcher: reply({ results: [base] }) })).street).toBeNull()
    expect((await reverseLookup(1, 2, { apiKey: 'k', fetcher: reply({ results: [{ ...base, street: 'x'.repeat(200) }] }) })).street).toBeNull()
  })
})
