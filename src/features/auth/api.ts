import type { Place } from '@/features/geo/geoapify'
import { requireSupabase } from '@/lib/supabase'
import { setRecovery } from './recovery'

const appUrl = (path: string) => new URL(path, window.location.origin).toString()

export async function signUp(input: {
  email: string
  password: string
  displayName: string
  localityText: string
  /** A place chosen from search results; its point is kept with the profile. */
  home?: Place | null
  captchaToken?: string
}) {
  const { data, error } = await requireSupabase().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: appUrl('/auth/callback'),
      captchaToken: input.captchaToken,
      data: {
        display_name: input.displayName,
        home_locality_text: input.localityText,
        ...(input.home && {
          home_place_ref: input.home.id,
          home_lat: input.home.lat,
          home_lng: input.home.lng,
          home_city: input.home.city,
          home_country_code: input.home.countryCode,
        }),
      },
    },
  })
  if (error) throw error
  return { signedIn: data.session !== null }
}

export async function signIn(input: { email: string; password: string; captchaToken?: string }) {
  const { email, password, captchaToken } = input
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password, options: { captchaToken } })
  if (error) throw error
}

/** Signs out this browser only. */
export async function signOut() {
  const { auth } = requireSupabase()
  const { error } = await auth.signOut({ scope: 'local' })
  // The stored session can be removed even when the server call fails.
  if (error && (await auth.getSession()).data.session) throw error
}

export async function resendVerification(input: { email: string; captchaToken?: string }) {
  const { error } = await requireSupabase().auth.resend({
    type: 'signup',
    email: input.email,
    options: { emailRedirectTo: appUrl('/auth/callback'), captchaToken: input.captchaToken },
  })
  if (error) throw error
}

export async function requestPasswordReset(input: { email: string; captchaToken?: string }) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(input.email, {
    redirectTo: appUrl('/reset-password'),
    captchaToken: input.captchaToken,
  })
  if (error) throw error
}

export async function updatePassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password })
  if (error) throw error
  setRecovery(null)
}

export async function signOutOtherDevices() {
  const { error } = await requireSupabase().auth.signOut({ scope: 'others' })
  if (error) throw error
}
