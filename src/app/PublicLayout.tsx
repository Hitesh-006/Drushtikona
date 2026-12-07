import { useTranslation } from 'react-i18next'
import { Link, Outlet } from 'react-router'
import { Logo } from '@/components/Logo'
import { LogoutError } from '@/components/LogoutError'
import { Notice } from '@/components/Notice'
import { SkipLink } from '@/components/SkipLink'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { useAuth } from '@/features/auth/context'
import { useLogout } from '@/features/auth/useLogout'
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher'
import { ThemeToggle } from "@/components/theme-toggle";
import { TranslationNotice } from '@/i18n/TranslationNotice'
import { env } from '@/lib/supabase'

export function PublicLayout() {
  const { t } = useTranslation()
  const { loading, session } = useAuth()
  const logout = useLogout()

  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b bg-card">
        <nav aria-label={t('common.mainNav')} className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
          <Logo />
          <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
            <ThemeToggle />
            <LanguageSwitcher />
            <Link className="hidden px-2 py-1 hover:underline sm:inline" to="/explore">
              {t('common.explore')}
            </Link>
            <Link className="hidden px-2 py-1 hover:underline sm:inline" to="/areas">
              {t('nav.areas')}
            </Link>
            <Link className="hidden px-2 py-1 hover:underline sm:inline" to="/status">
              {t('common.systemStatus')}
            </Link>
            {loading ? null : session ? (
              <>
                <Link className={buttonVariants({ size: 'sm' })} to="/dashboard">
                  {t('common.dashboard')}
                </Link>
                <Button size="sm" variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
                  {t('common.logOut')}
                </Button>
              </>
            ) : (
              <>
                <Link className={buttonVariants({ size: 'sm', variant: 'outline' })} to="/login">
                  {t('common.logIn')}
                </Link>
                <Link className={buttonVariants({ size: 'sm' })} to="/register">
                  {t('common.register')}
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <TranslationNotice />
      {!env.ok && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
          <Notice tone="error">{t('layout.noSupabase')}</Notice>
        </div>
      )}
      {logout.isError && <LogoutError />}
      <div className="flex-1">
        <Outlet />
      </div>
      <footer className="border-t bg-card">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>{t('layout.devNote')}</p>
          <p>{t('layout.notAcknowledged')}</p>
        </div>
      </footer>
    </div>
  )
}
