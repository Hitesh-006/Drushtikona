import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, headersFile, headersFor, supabaseOrigin } from './securityHeaders'

describe('security headers', () => {
  it('uses only the origin of the Supabase URL and refuses anything that could add rules', () => {
    expect(supabaseOrigin('https://abc.supabase.co/rest/v1?x=1')).toBe('https://abc.supabase.co')
    expect(supabaseOrigin("https://abc.supabase.co; script-src 'unsafe-inline'")).toBeNull()
    expect(supabaseOrigin('javascript:alert(1)')).toBeNull()
    expect(supabaseOrigin(undefined)).toBeNull()
  })

  it('allows scripts only from this site and the bot check, and the database over https and wss', () => {
    const csp = contentSecurityPolicy('https://abc.supabase.co')
    expect(csp).toContain("script-src 'self' https://challenges.cloudflare.com;")
    expect(csp).not.toMatch(/script-src[^;]*unsafe/)
    expect(csp).toContain('connect-src \'self\' https://abc.supabase.co wss://abc.supabase.co')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(contentSecurityPolicy(undefined)).not.toContain('undefined')
  })

  it('writes the Cloudflare file and matches paths the same way', () => {
    const file = headersFile('https://abc.supabase.co')
    expect(file).toMatch(/^\/\*\n {2}Content-Security-Policy: /m)
    expect(file).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable')
    expect(headersFor('/wards/W-1', undefined)['Cache-Control']).toBeUndefined()
    expect(headersFor('/assets/index-abc.js', undefined)['Cache-Control']).toContain('immutable')
    expect(headersFor('/assets/index-abc.js', undefined)['X-Frame-Options']).toBe('DENY')
  })
})
