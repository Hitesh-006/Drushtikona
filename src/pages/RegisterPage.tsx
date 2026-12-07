import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { Field } from '@/components/forms/Field'
import { useZodForm } from '@/components/forms/useZodForm'
import { Notice } from '@/components/Notice'
import { PageShell } from '@/components/PageShell'
import { Button } from '@/components/ui/button'
import { signUp } from '@/features/auth/api'
import { useAuth } from '@/features/auth/context'
import { authErrorKey } from '@/features/auth/errors'
import { registerSchema } from '@/features/auth/schemas'
import { useCaptcha } from '@/features/auth/useCaptcha'
import { homeLabel, type Place } from '@/features/geo/geoapify'
import { HomePlacePicker } from '@/features/geo/HomePlacePicker'
import { env } from '@/lib/supabase'

export function RegisterPage() {
  const { t } = useTranslation()
  const { session } = useAuth()
  const captcha = useCaptcha()
  const register = useMutation({ mutationFn: signUp, onSettled: captcha.reset })
  const geoKey = env.ok ? env.geoapifyKey : null
  const [home, setHome] = useState<Place | null>(null)
  // Choosing from the list is the default; typing is the way out when the search cannot find the place or is down.
  const [typing, setTyping] = useState(false)
  const picking = Boolean(geoKey) && !typing
  const { errors, onSubmit } = useZodForm(registerSchema, (values) =>
    register.mutate({ ...values, home: picking ? home : null, captchaToken: captcha.token }),
  )

  if (session) return <Navigate to="/dashboard" replace />

  if (register.isSuccess && !register.data.signedIn) {
    return (
      <PageShell title={t('auth.register.checkEmailTitle')}>
        <Notice tone="success">
          <Trans i18nKey="auth.register.checkEmail" values={{ email: register.variables.email }} components={{ strong: <strong /> }} />
        </Notice>
        <p className="text-sm">
          {t('auth.register.haveAccount')} <Link className="underline" to="/login">{t('auth.login.title')}</Link>
        </p>
      </PageShell>
    )
  }

  return (
    <PageShell title={t('auth.register.title')}>
      {register.isError && <Notice tone="error">{t(authErrorKey(register.error))}</Notice>}
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Field label={t('auth.displayName')} name="displayName" autoComplete="nickname" error={errors.displayName} />
        <Field label={t('auth.email')} name="email" type="email" autoComplete="email" error={errors.email} />
        {picking && geoKey ? (
          <div>
            <input type="hidden" name="localityText" value={home ? homeLabel(home) : ''} />
            <HomePlacePicker
              apiKey={geoKey}
              value={home}
              onChange={setHome}
              errorId={errors.localityText && !home ? 'localityText-error' : undefined}
            />
            {errors.localityText && !home && (
              <p id="localityText-error" className="mt-1 text-sm text-destructive">{t('validation.chooseLocality')}</p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">{t('auth.localityPickHint')}</p>
            <Button type="button" variant="link" className="h-auto px-0" onClick={() => setTyping(true)}>
              {t('auth.typeInstead')}
            </Button>
          </div>
        ) : (
          <div>
            <Field label={t('auth.homeLocality')} name="localityText" hint={t('auth.localityHint')} error={errors.localityText} />
            {geoKey && (
              <Button type="button" variant="link" className="h-auto px-0" onClick={() => setTyping(false)}>
                {t('auth.searchInstead')}
              </Button>
            )}
          </div>
        )}
        <Field label={t('auth.password')} name="password" type="password" autoComplete="new-password" error={errors.password} />
        <Field
          label={t('auth.confirmPassword')}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword}
        />
        {captcha.element}
        {captcha.missing && <p className="text-sm text-muted-foreground">{t('auth.captchaWait')}</p>}
        <Button type="submit" className="w-full" disabled={register.isPending || captcha.missing}>
          {register.isPending ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
      <p className="text-sm">
        {t('auth.register.haveAccount')} <Link className="underline" to="/login">{t('auth.login.title')}</Link>
      </p>
    </PageShell>
  )
}
