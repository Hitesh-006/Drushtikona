import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Notice } from '@/components/Notice'
import { StatusChip } from '@/features/issues/IssueBadges'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { AreaKind, RoadStretch } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { fetchAreaRoads } from './api'

const SHOWN = 10

function Stretch({ s }: { s: RoadStretch }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  return (
    <li className="rounded-xl border bg-background p-3">
      <details>
        <summary className="cursor-pointer">
          <span className="font-medium">{s.road_name}</span>
          <span className="block text-sm text-muted-foreground">
            {t('roads.stretch', { n: s.reports, m: s.span_m, open: s.open_now, fixed: s.fixed })}
          </span>
          <span className={cn('block text-sm', s.repairs_failed > 0 ? 'font-medium text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
            {s.repairs_failed > 0 ? t('roads.failed', { n: s.repairs_failed }) : t('roads.noneFailed')}
          </span>
        </summary>
        <ul className="mt-2 space-y-1.5">
          {s.issues.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0">
                <Link className="underline" to={`/issues/${i.id}`}>{i.title}</Link>
                <span className="text-muted-foreground"> · {formatDate(i.created_at, lang)}</span>
              </span>
              <StatusChip status={i.status} />
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

/** Road stretches of a ward or district, the ones whose repairs keep failing first. */
export function AreaRoads({ kind, code }: { kind: AreaKind; code: string }) {
  const { t } = useTranslation()
  const roads = useQuery({ queryKey: ['area-roads', kind, code], queryFn: () => fetchAreaRoads(kind, code) })
  const list = roads.data ?? []
  // Links from an issue page end in #roads; the section appears only after loading, so scroll then.
  const { hash } = useLocation()
  const loaded = roads.isSuccess
  useEffect(() => {
    if (loaded && hash === '#roads') document.getElementById('roads')?.scrollIntoView()
  }, [loaded, hash])
  return (
    <section id="roads" aria-labelledby="roads-title" className="scroll-mt-20 rounded-2xl border bg-card p-5 shadow-sm">
      <h2 id="roads-title" className="text-lg font-semibold">{t('roads.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('roads.scope')}</p>
      {roads.isPending && <p role="status" className="mt-2">{t('common.loading')}</p>}
      {roads.isError && <div className="mt-2"><Notice tone="error">{t('roads.loadError')}</Notice></div>}
      {roads.data && list.length === 0 && <p className="mt-3">{t('roads.none')}</p>}
      {list.length > 0 && (
        <ul className="mt-3 space-y-2">
          {list.slice(0, SHOWN).map((s) => (
            <Stretch key={s.stretch} s={s} />
          ))}
        </ul>
      )}
      <p className="mt-3 max-w-[70ch] text-xs text-muted-foreground">{t('roads.how')}</p>
    </section>
  )
}
