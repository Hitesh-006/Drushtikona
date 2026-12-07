import { LogOut, Menu, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet } from 'react-router'
import { Logo } from '@/components/Logo'
import { LogoutError } from '@/components/LogoutError'
import { SkipLink } from '@/components/SkipLink'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/features/auth/useLogout'
import { useRoles } from '@/features/auth/useRoles'
import { fetchUnreadCount } from '@/features/community/api'
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher'
import { ThemeToggle } from "@/components/theme-toggle";
import { TranslationNotice } from '@/i18n/TranslationNotice'
import { cn } from '@/lib/utils'
import { adminNav, mainNav, moderationNav, secondaryNav, type NavItem } from './nav'

function NavList({ items, onNavigate, unread = 0 }: { items: NavItem[]; onNavigate: () => void; unread?: number }) {
  const { t } = useTranslation()
  return (
    <ul className="space-y-1">
      {items.map(({ to, labelKey, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-accent',
                isActive && 'bg-accent text-primary',
              )
            }
          >
            <Icon aria-hidden className="size-4" />
            {t(labelKey)}
            {to === '/notifications' && unread > 0 && (
              <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                {unread > 99 ? '99+' : unread}
                <span className="sr-only"> {t('notifications.unread')}</span>
              </span>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

/** Signed-in layout. Route access is enforced by RequireAuth and, for data, by the database. */
export function AppShell() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const logout = useLogout()
  const { isModerator, isAdmin } = useRoles()
  // Polled gently; a push channel is not worth the cost at pilot scale.
  const unread = useQuery({ queryKey: ['unread-count'], queryFn: fetchUnreadCount, refetchInterval: 60_000 })
  const close = () => setOpen(false)

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <SkipLink />
      <aside className="border-b bg-card md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-4 py-3">
          <Logo />
          <Button
            variant="outline"
            size="sm"
            className="md:hidden"
            aria-expanded={open}
            aria-controls="app-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X aria-hidden className="size-4" /> : <Menu aria-hidden className="size-4" />}
            {open ? t('common.closeMenu') : t('common.menu')}
          </Button>
        </div>
        <nav id="app-nav" aria-label={t('common.mainNav')} className={cn('px-3 pb-4', open ? 'block' : 'hidden', 'md:block')}>
          <NavList items={mainNav} onNavigate={close} unread={unread.data ?? 0} />
          <hr className="my-3" />
          <NavList items={[...(isModerator ? [moderationNav] : []), ...(isAdmin ? [adminNav] : []), ...secondaryNav]} onNavigate={close} />
          <Button
            variant="outline"
            className="mt-4 w-full"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            <LogOut aria-hidden className="size-4" />
            {t('common.logOut')}
          </Button>
          <ThemeToggle />
          <LanguageSwitcher className="mt-3" />
        </nav>
      </aside>
      <div>
        <TranslationNotice />
        {logout.isError && <LogoutError />}
        <Outlet />
      </div>
    </div>
  )
}
