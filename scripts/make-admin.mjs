#!/usr/bin/env node
// Makes an existing account an admin, using the server key. For the very first admin (later ones are made
// in the app under Team and roles). The person must have registered and confirmed their email first.
//
// Windows cmd:
//   set SUPABASE_URL=https://your-project.supabase.co
//   set SUPABASE_SERVICE_ROLE_KEY=your-secret-key
//   node scripts/make-admin.mjs you@example.com
//
// The secret key gives full access: type it only in your own terminal, never in a file in the repository.
import { createClient } from '@supabase/supabase-js'

export async function makeAdmin(supabase, email) {
  const { data, error } = await supabase.rpc('bootstrap_admin', { p_email: email })
  if (error) {
    if (error.message.includes('not_found')) return { ok: false, message: `No account with the email ${email}. Register first, then run this again.` }
    if (error.message.includes('invalid_input')) return { ok: false, message: 'Give a valid email address.' }
    return { ok: false, message: `Could not make the admin: ${error.message}` }
  }
  return { ok: true, message: `${email} is an admin (user ${data}). Sign out and in again to see the admin pages.` }
}

if (process.argv[1]?.endsWith('make-admin.mjs')) {
  const email = process.argv[2]
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!email) {
    console.error('Usage: node scripts/make-admin.mjs you@example.com')
    process.exit(1)
  }
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first (see the top of this file).')
    process.exit(1)
  }
  const result = await makeAdmin(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), email)
  console[result.ok ? 'log' : 'error'](result.message)
  process.exit(result.ok ? 0 : 1)
}
