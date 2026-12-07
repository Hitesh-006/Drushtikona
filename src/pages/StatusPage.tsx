import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, CircleSlash, Clock3, RefreshCw, XCircle, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buildTime, fetchSystemStatus, runChecks, SLOW_MS, type CheckState } from '@/features/status/checks'
import { daysBetween } from '@/features/resolution/api'
import { currentLanguage } from '@/i18n'
import { formatDate, formatDateTime } from '@/i18n/format'
import { cn } from '@/lib/utils'

const look: Record<CheckState, { icon: LucideIcon; tone: string }> = {
  ok: { icon: CheckCircle2, tone: 'text-emerald-800 dark:text-emerald-300' },
  slow: { icon: Clock3, tone: 'text-amber-800 dark:text-amber-300' },
  down: { icon: XCircle, tone: 'text-red-800 dark:text-red-300' },
  off: { icon: CircleSlash, tone: 'text-muted-foreground' },
}
/** The cleanup runs nightly; two missed nights in a row is worth saying out loud. */
const CLEANUP_LATE_DAYS = 2
/** The outside check runs hourly; GitHub can delay a scheduled run, so only a gap of 3 hours counts as late. */
const LIVE_LATE_HOURS = 3

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl border bg-background p-3">
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

/** Live checks run from this browser, plus public figures about how the service is keeping up. */
export function StatusPage() {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const checks = useQuery({ queryKey: ['status-checks'], queryFn: runChecks, refetchOnWindowFocus: false, staleTime: 0, gcTime: 0 })
  const figures = useQuery({ queryKey: ['system-status'], queryFn: fetchSystemStatus, retry: false })
  const results = checks.data ?? []
  const allDown = results.length > 0 && results.every((r) => r.state === 'down')
  const anyBad = results.some((r) => r.state === 'down' || r.state === 'slow')
  const built = buildTime()
  const f = figures.data
  const hours = (n: number | null) => (n === null ? '–' : n < 1 ? t('systemStatus.underHour') : t('systemStatus.hours', { n: Math.round(n) }))
  const cleanupLate = f?.cleanup_last_success ? daysBetween(f.cleanup_last_success) >= CLEANUP_LATE_DAYS : false
  // Measured against the database clock, so a wrong clock on the visitor's device does not matter.
  const liveLate = f?.live_last_run ? new Date(f.server_time).getTime() - new Date(f.live_last_run).getTime() > LIVE_LATE_HOURS * 3_600_000 : false

  return (
    <main id="main" className="m-rise mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('planned.status.title')}</h1>
      <p className="mt-2 max-w-[70ch] text-muted-foreground">{t('systemStatus.intro')}</p>

      <section aria-labelledby="checks-title" className="mt-6 rounded-2xl border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="checks-title" className="text-lg font-semibold">{t('systemStatus.checksTitle')}</h2>
          <Button variant="outline" size="sm" disabled={checks.isFetching} onClick={() => checks.refetch()}>
            <RefreshCw aria-hidden className={cn('size-4', checks.isFetching && 'animate-spin motion-reduce:animate-none')} />
            {checks.isFetching ? t('systemStatus.checking') : t('systemStatus.checkAgain')}
          </Button>
        </div>
        <p role="status" className="mt-1 text-sm text-muted-foreground">
          {checks.isFetching
            ? t('systemStatus.checking')
            : results.length === 0
              ? ''
              : anyBad
                ? t('systemStatus.summaryProblem')
                : t('systemStatus.summaryOk')}
        </p>
        <ul className="mt-4 divide-y">
          <li className="flex items-start gap-3 py-3">
            <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-800 dark:text-emerald-300" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t('systemStatus.checks.website.name')}</p>
              <p className="text-sm text-muted-foreground">
                {built ? t('systemStatus.checks.website.built', { date: formatDate(built, lang) }) : t('systemStatus.checks.website.ok')}
              </p>
            </div>
            <span className="text-sm text-emerald-800 dark:text-emerald-300">{t('systemStatus.states.ok')}</span>
          </li>
          {results.map((r) => {
            const { icon: Icon, tone } = look[r.state]
            return (
              <li key={r.id} className="flex items-start gap-3 py-3">
                <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', tone)} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t(`systemStatus.checks.${r.id}.name`)}</p>
                  <p className="text-sm text-muted-foreground">{t(`systemStatus.checks.${r.id}.what`)}</p>
                </div>
                <span className={cn('text-right text-sm', tone)}>
                  {t(`systemStatus.states.${r.state}`)}
                  {r.ms !== null && <span className="block text-xs text-muted-foreground tabular-nums">{t('systemStatus.ms', { n: r.ms })}</span>}
                </span>
              </li>
            )
          })}
        </ul>
        {allDown && <Notice tone="error">{t('systemStatus.allDown')}</Notice>}
        <p className="mt-3 text-xs text-muted-foreground">{t('systemStatus.checksNote', { ms: SLOW_MS })}</p>
      </section>

      <section aria-labelledby="activity-title" className="mt-6 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 id="activity-title" className="text-lg font-semibold">{t('systemStatus.activityTitle')}</h2>
        {figures.isPending && <p role="status" className="mt-2">{t('common.loading')}</p>}
        {figures.isError && <div className="mt-2"><Notice tone="error">{t('systemStatus.activityError')}</Notice></div>}
        {f && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              <Figure value={String(f.pending_now)} label={t('systemStatus.figures.pending')} />
              <Figure value={hours(f.oldest_pending_hours)} label={t('systemStatus.figures.oldestPending')} />
              <Figure value={hours(f.median_review_hours_30d)} label={t('systemStatus.figures.medianReview')} />
              <Figure value={String(f.published_7d)} label={t('systemStatus.figures.published7d')} />
              <Figure value={String(f.resolved_30d)} label={t('systemStatus.figures.resolved30d')} />
              <Figure value={String(f.published_total)} label={t('systemStatus.figures.publishedTotal')} />
            </div>
            <h3 className="mt-5 font-medium">{t('systemStatus.cleanup.title')}</h3>
            <p className={cn('text-sm', f.cleanup_last_ok === false || cleanupLate ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
              {f.cleanup_last_run === null
                ? t('systemStatus.cleanup.never')
                : f.cleanup_last_ok
                  ? t('systemStatus.cleanup.ok', { date: formatDate(f.cleanup_last_run, lang) })
                  : f.cleanup_last_success
                    ? t('systemStatus.cleanup.failed', { date: formatDate(f.cleanup_last_run, lang), ok: formatDate(f.cleanup_last_success, lang) })
                    : t('systemStatus.cleanup.failedNever', { date: formatDate(f.cleanup_last_run, lang) })}
              {cleanupLate && f.cleanup_last_ok && ` ${t('systemStatus.cleanup.late')}`}
            </p>
            <h3 className="mt-5 font-medium">{t('systemStatus.live.title')}</h3>
            <p className={cn('text-sm', f.live_last_ok === false || liveLate ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
              {f.live_last_run === null
                ? t('systemStatus.live.never')
                : t(f.live_last_ok ? 'systemStatus.live.ok' : 'systemStatus.live.failed', { time: formatDateTime(f.live_last_run, lang) })}
              {liveLate && ` ${t('systemStatus.live.late', { n: LIVE_LATE_HOURS })}`}
            </p>
            {f.live_runs_7d > 0 && (
              <p className="text-sm text-muted-foreground">{t('systemStatus.live.week', { ok: f.live_ok_7d, runs: f.live_runs_7d })}</p>
            )}
          </>
        )}
      </section>

      <p className="mt-6 max-w-[70ch] text-sm text-muted-foreground">{t('systemStatus.reportProblem')}</p>
    </main>
  )
}
