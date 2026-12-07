import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { areaLabel, areaParent, fetchAreaCard, fetchAreaHealth, fetchAreaTrend } from '@/features/areas/api'
import { band } from '@/features/neighbourhood/api'
import { HealthCard, OpenProblems } from '@/features/neighbourhood/HealthCard'
import { TrendChart } from '@/features/neighbourhood/TrendChart'
import { fetchAreaRoads } from '@/features/roads/api'
import { AreaRoads } from '@/features/roads/AreaRoads'
import type { CardSpec } from '@/features/share/card'
import { ShareBar } from '@/features/share/ShareBar'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { AreaCard, AreaHealth, AreaKind, RoadStretch } from '@/lib/database.types'
import { cn } from '@/lib/utils'

function Figure({ value, label, warn = false }: { value: number; label: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border bg-background p-3">
      <p className={cn('text-3xl font-bold tabular-nums', warn && value > 0 ? 'text-red-800 dark:text-red-300' : '')}>{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

function ComplaintFigures({ card }: { card: AreaCard }) {
  const { t } = useTranslation()
  return (
    <section aria-labelledby="authority-title" className="rounded-2xl border bg-card p-5 shadow-sm">
      <h2 id="authority-title" className="text-lg font-semibold">{t('cards.authority.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('cards.authority.scope')}</p>
      {card.complaints_filed === 0 ? (
        <p className="mt-3">{t('cards.authority.none')}</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Figure value={card.complaints_filed} label={t('cards.authority.filed')} />
          <Figure value={card.complaints_answered} label={t('cards.authority.answered')} />
          <Figure value={card.complaints_waiting_30} label={t('cards.authority.waiting')} warn />
          <Figure value={card.complaints_closed_still_open} label={t('cards.authority.closedOpen')} warn />
        </div>
      )}
      <p className="mt-3 max-w-[70ch] text-xs text-muted-foreground">{t('cards.authority.note')}</p>
    </section>
  )
}

function shareContent(card: AreaCard, h: AreaHealth, worst: RoadStretch | null, label: string, parent: string, url: string, t: ReturnType<typeof useTranslation>['t']) {
  const lines = [
    t('share.area.headline', { place: label, parent }),
    t('share.area.counts', { open: h.open_now, fixed: h.resolved }),
    h.score === null ? null : t('share.area.score', { score: h.score, band: t(`neighbourhood.bands.${band(h.score)}`) }),
    card.complaints_closed_still_open > 0 ? t('share.area.closedOpen', { n: card.complaints_closed_still_open }) : null,
    worst ? t('share.area.road', { road: worst.road_name, n: worst.repairs_failed }) : null,
    t('share.area.see', { url }),
  ]
  const text = lines.filter(Boolean).join('\n')
  const spec: CardSpec = {
    eyebrow: parent,
    title: label,
    // The score itself is the big figure; the pill is only needed when there is no score yet.
    status: h.score === null ? { text: t('neighbourhood.notEnough'), tone: 'neutral' } : null,
    hero:
      h.score === null
        ? null
        : { value: String(h.score), suffix: '/100', label: t('neighbourhood.chiTitle'), tone: ({ good: 'good', fair: 'warn', poor: 'bad' } as const)[band(h.score)] },
    stats: [
      { value: String(h.open_now), label: t('share.card.openNow') },
      { value: String(h.resolved), label: t('share.card.fixed180') },
      { value: String(card.complaints_closed_still_open), label: t('share.card.closedOpen') },
    ],
    footer: url.replace(/^https?:\/\//, ''),
  }
  return { text, spec }
}

/** Public report card for one ward or district: health, trend, open problems and how complaints went. */
export function AreaPage({ kind }: { kind: AreaKind }) {
  const { t } = useTranslation()
  const { code = '' } = useParams()
  const lang = currentLanguage()
  const card = useQuery({ queryKey: ['area-card', kind, code], queryFn: () => fetchAreaCard(kind, code), enabled: code.length > 0 })
  const id = card.data?.id
  const health = useQuery({ queryKey: ['area-health', kind, id], queryFn: () => fetchAreaHealth(kind, id!), enabled: Boolean(id) })
  const trend = useQuery({ queryKey: ['area-trend', kind, id], queryFn: () => fetchAreaTrend(kind, id!), enabled: Boolean(id) })
  // Same query as the Roads section, so it is fetched once.
  const roads = useQuery({ queryKey: ['area-roads', kind, code], queryFn: () => fetchAreaRoads(kind, code), enabled: Boolean(id) })

  if (card.isPending) return <p className="p-8" role="status">{t('common.loading')}</p>
  if (card.isError) {
    return (
      <main id="main" className="mx-auto max-w-xl space-y-3 px-4 py-16">
        <Notice tone="error">{t('cards.loadError')}</Notice>
        <Button variant="outline" onClick={() => card.refetch()}>{t('common.tryAgain')}</Button>
      </main>
    )
  }
  if (card.data === null) {
    return (
      <main id="main" className="m-fade mx-auto max-w-xl px-4 py-16">
        <h1 className="text-2xl font-semibold">{t('cards.notFoundTitle')}</h1>
        <p className="mt-2">{t('cards.notFound')}</p>
        <Link className="mt-4 inline-block underline" to="/areas">{t('cards.allCards')}</Link>
      </main>
    )
  }

  const a = card.data
  const label = areaLabel(a, t, lang)
  const parent = areaParent(a, lang)
  const url = `${window.location.origin}/${kind === 'ward' ? 'wards' : 'districts'}/${encodeURIComponent(a.code)}`
  const worst = roads.data?.find((r) => r.repairs_failed > 0) ?? null
  const share = health.data ? shareContent(a, health.data, worst, label, parent, url, t) : null

  return (
    <main id="main" className="m-rise mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <nav aria-label={t('cards.breadcrumb')} className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li><Link className="underline" to="/areas">{t('cards.title')}</Link></li>
          <li aria-hidden><ChevronRight className="size-3.5" /></li>
          <li>{kind === 'ward' ? a.city : a.state}</li>
        </ol>
      </nav>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{label}</h1>
      <p className="mt-1 text-muted-foreground">{kind === 'ward' ? parent : t('cards.districtOf', { state: a.state })}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {a.valid_from
          ? t('cards.boundary', { source: a.source, date: formatDate(a.valid_from, lang) })
          : t('cards.boundaryUndated', { source: a.source })}
      </p>
      {kind === 'district' && <p className="mt-1 text-xs text-muted-foreground">{t('cards.districtIncludesWards')}</p>}

      <div className="mt-5 space-y-6">
        {health.isPending && <p role="status">{t('common.loading')}</p>}
        {health.isError && (
          <div className="space-y-2">
            <Notice tone="error">{t('neighbourhood.loadError')}</Notice>
            <Button variant="outline" onClick={() => health.refetch()}>{t('common.tryAgain')}</Button>
          </div>
        )}
        {share && (
          <section aria-labelledby="share-title" className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 id="share-title" className="text-lg font-semibold">{t('share.areaTitle')}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{t('share.areaHint')}</p>
            <ShareBar text={share.text} url={url} card={() => share.spec} title={label} />
          </section>
        )}
        {health.data && <HealthCard h={health.data} scope={t('cards.chiScope', { place: label })} />}
        <ComplaintFigures card={a} />
        <AreaRoads kind={kind} code={a.code} />
        <section aria-labelledby="trend-title" className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 id="trend-title" className="text-lg font-semibold">{t('neighbourhood.trend.title')}</h2>
          {trend.isError && <Notice tone="error">{t('neighbourhood.loadError')}</Notice>}
          {trend.data && <TrendChart months={trend.data} />}
        </section>
        {health.data && <OpenProblems h={health.data} empty={t('cards.openEmpty')} />}
      </div>
    </main>
  )
}

export const WardPage = () => <AreaPage kind="ward" />
export const DistrictPage = () => <AreaPage kind="district" />
