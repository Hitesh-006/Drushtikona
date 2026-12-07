// Response headers for the deployed site, written to dist/_headers at build time (Cloudflare reads that file) and
// applied by `vite preview`, so the browser tests run under the same rules as the live site.
//
// The Content-Security-Policy lists every outside address the app talks to. Adding a new service means adding it
// here; the browser tests fail on any blocked request.

const GEOAPIFY_API = 'https://api.geoapify.com'
const GEOAPIFY_TILES = 'https://maps.geoapify.com'
const TURNSTILE = 'https://challenges.cloudflare.com'

/** The origin of the Supabase project, or null if the value is not a plain http(s) URL. */
export function supabaseOrigin(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null
  } catch {
    return null
  }
}

export function contentSecurityPolicy(supabaseUrl: string | undefined): string {
  const supabase = supabaseOrigin(supabaseUrl)
  const realtime = supabase?.replace(/^http/, 'ws')
  const list = (...items: (string | null | undefined)[]) => items.filter(Boolean).join(' ')
  return [
    `default-src 'self'`,
    `script-src ${list(`'self'`, TURNSTILE)}`,
    // Inline styles are allowed: Leaflet writes style="" into map markers. Styles cannot run code; scripts stay
    // locked to this site and Cloudflare's bot check.
    `style-src 'self' 'unsafe-inline'`,
    `img-src ${list(`'self'`, 'data:', 'blob:', GEOAPIFY_TILES, supabase)}`,
    `font-src 'self'`,
    // The status page fetches one map tile to check the map service.
    `connect-src ${list(`'self'`, supabase, realtime, GEOAPIFY_API, GEOAPIFY_TILES)}`,
    `frame-src ${TURNSTILE}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

/** Headers by path pattern, in Cloudflare `_headers` order. */
export function securityHeaders(supabaseUrl: string | undefined): [string, Record<string, string>][] {
  return [
    [
      '/*',
      {
        'Content-Security-Policy': contentSecurityPolicy(supabaseUrl),
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        // Location is used to place a report; nothing else the browser offers is needed.
        'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy': 'same-origin',
      },
    ],
    // File names under /assets change with every build, so browsers may keep them for a year.
    ['/assets/*', { 'Cache-Control': 'public, max-age=31536000, immutable' }],
  ]
}

export function headersFile(supabaseUrl: string | undefined): string {
  return (
    '# Written by the build (src/lib/securityHeaders.ts). Do not edit dist/_headers by hand.\n' +
    securityHeaders(supabaseUrl)
      .map(([path, headers]) => [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join('\n'))
      .join('\n\n') +
    '\n'
  )
}

/** The headers for one request path, matching the `/*` and `/dir/*` patterns used above. */
export function headersFor(path: string, supabaseUrl: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [pattern, headers] of securityHeaders(supabaseUrl)) {
    const prefix = pattern.slice(0, -1)
    if (path.startsWith(prefix)) Object.assign(out, headers)
  }
  return out
}
