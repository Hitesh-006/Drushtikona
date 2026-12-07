import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { CategoryDisc, StatusChip } from '@/features/issues/IssueBadges'
import { daysBetween } from '@/features/resolution/api'
import type { AreaHealth, IssueCategory } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { band } from './api'

const bandStyle = {
  good: { text: 'text-emerald-800 dark:text-emerald-300', bar: 'bg-emerald-600', chip: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200' },
  fair: { text: 'text-amber-800 dark:text-amber-300', bar: 'bg-amber-500', chip: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200' },
  poor: { text: 'text-red-800 dark:text-red-300', bar: 'bg-red-600', chip: 'bg-red-100 dark:bg-red-950 text-red-900 dark:text-red-200' },
}
const MIN_PUBLISHED = 5

function Part({ label, weight, value, fact }: { label: string; weight: number; value: number | null; fact: string }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">
          {label} <span className="font-normal text-muted-foreground">{t('neighbourhood.weight', { n: weight })}</span>
        </span>
        <span className="tabular-nums">{value === null ? t('neighbourhood.noData') : `${value}/100`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
        {value !== null && <div className={cn('h-full rounded-full', bandStyle[band(value)].bar)} style={{ width: `${value}%` }} />}
      </div>
      <p className="text-xs text-muted-foreground">{fact}</p>
    </div>
  )
}

export function HealthCard({ h, scope }: { h: AreaHealth; scope: string }) {
  const { t } = useTranslation()
  const median = h.median_fix_days === null ? null : Number(h.median_fix_days)
  const b = h.score === null ? null : band(h.score)
  return (
    <section aria-labelledby="chi-title" className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 id="chi-title" className="text-lg font-semibold">{t('neighbourhood.chiTitle')}</h2>
      <p className="text-sm text-muted-foreground">{scope}</p>
      <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,13rem)_1fr]">
        <div>
          {h.score === null || b === null ? (
            <div className="rounded-xl border border-dashed p-4">
              <p className="text-lg font-semibold">{t('neighbourhood.notEnough')}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('neighbourhood.notEnoughBody', { n: h.published, min: MIN_PUBLISHED })}
              </p>
            </div>
          ) : (
            <div>
              <p className={cn('text-6xl font-bold tabular-nums tracking-tight', bandStyle[b].text)}>
                {h.score}
                <span className="text-xl font-medium text-muted-foreground">/100</span>
              </p>
              <p className={cn('mt-2 inline-block rounded-full px-3 py-1 text-sm font-medium', bandStyle[b].chip)}>
                {t(`neighbourhood.bands.${b}`)}
              </p>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <Part
            label={t('neighbourhood.parts.fixRate')}
            weight={40}
            value={h.fix_rate_score}
            fact={h.published === 0 ? t('neighbourhood.facts.nonePublished') : t('neighbourhood.facts.fixRate', { n: h.resolved, total: h.published })}
          />
          <Part
            label={t('neighbourhood.parts.speed')}
            weight={20}
            value={h.speed_score}
            fact={median === null ? t('neighbourhood.facts.noFixes') : t('neighbourhood.facts.speed', { days: median })}
          />
          <Part
            label={t('neighbourhood.parts.backlog')}
            weight={25}
            value={h.backlog_score}
            fact={h.open_now === 0 ? t('neighbourhood.facts.noOpen') : t('neighbourhood.facts.backlog', { n: h.overdue_now, total: h.open_now })}
          />
          <Part
            label={t('neighbourhood.parts.recurrence')}
            weight={15}
            value={h.recurrence_score}
            fact={h.published === 0 ? t('neighbourhood.facts.nonePublished') : t('neighbourhood.facts.recurrence', { n: h.recurrences, total: h.published })}
          />
        </div>
      </div>
      <details className="mt-5 text-sm">
        <summary className="cursor-pointer underline">{t('neighbourhood.howTitle')}</summary>
        <div className="mt-2 max-w-[70ch] space-y-2 text-muted-foreground">
          <p>{t('neighbourhood.how1', { min: MIN_PUBLISHED })}</p>
          <p>{t('neighbourhood.how2')}</p>
          <p>{t('neighbourhood.how3')}</p>
        </div>
      </details>
    </section>
  )
}

/** Open problems by category and the ones waiting longest. */
export function OpenProblems({ h, empty }: { h: AreaHealth; empty: string }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="open-title" className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 id="open-title" className="text-lg font-semibold">{t('neighbourhood.openTitle', { n: h.open_now })}</h2>
      {h.open_now === 0 ? (
        <p className="mt-2 text-muted-foreground">{empty}</p>
      ) : (
        <>
          <ul className="mt-3 flex flex-wrap gap-2">
            {(Object.entries(h.open_by_category) as [IssueCategory, number][])
              .sort((a, b) => b[1] - a[1])
              .map(([category, n]) => (
                <li key={category} className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm">
                  <CategoryDisc category={category} severity={null} size={22} />
                  {t(`category.${category}`)}: {n}
                </li>
              ))}
          </ul>
          <h3 className="mt-5 font-medium">{t('neighbourhood.waitingLongest')}</h3>
          <ul className="mt-2 space-y-2">
            {h.oldest_open.map((o) => (
              <li key={o.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                <CategoryDisc category={o.category} severity={o.severity} size={32} />
                <div className="min-w-0 flex-1">
                  <Link className="block truncate font-medium hover:underline" to={`/issues/${o.id}`}>{o.title}</Link>
                  <p className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <Clock aria-hidden className="size-3.5" />
                    {t('resolution.openFor', { n: daysBetween(o.published_at) })}
                  </p>
                </div>
                <StatusChip status={o.status} className="shrink-0" />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
