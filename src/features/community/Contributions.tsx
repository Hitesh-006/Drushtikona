import { useQuery } from '@tanstack/react-query'
import { Award } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { badges, fetchContributions } from './api'
import { cn } from '@/lib/utils'

/** Counts and badges from verified work only, so they cannot be raised by posting more reports. */
export function Contributions() {
  const { t } = useTranslation()
  const data = useQuery({ queryKey: ['contributions'], queryFn: fetchContributions })
  if (data.isPending) return <p role="status">{t('common.loading')}</p>
  if (data.isError) return <p className="text-sm text-red-800 dark:text-red-300">{t('contributions.loadError')}</p>
  const c = data.data
  return (
    <section aria-labelledby="contrib-title" className="space-y-3">
      <h2 id="contrib-title" className="text-lg font-semibold">{t('contributions.title')}</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(['approved_reports', 'supports_received', 'comments_written', 'supports_given', 'fixes_confirmed', 'verifications'] as const).map((key) => (
          <div key={key} className="rounded-xl border bg-card px-3 py-2 text-center">
            <dd className="text-xl font-bold">{c[key]}</dd>
            <dt className="text-xs text-muted-foreground">{t(`contributions.${key}`)}</dt>
          </div>
        ))}
      </dl>
      <ul className="grid gap-2 sm:grid-cols-2">
        {badges.map((b) => {
          const value = c[b.metric]
          const earned = value >= b.target
          return (
            <li key={b.id} className={cn('flex items-center gap-3 rounded-xl border p-3', earned ? 'border-primary bg-accent' : 'border-dashed')}>
              <Award aria-hidden className={cn('size-7 shrink-0', earned ? 'text-primary' : 'text-muted-foreground')} />
              <div>
                <p className="font-medium">{t(`contributions.badges.${b.id}.name`)}</p>
                <p className="text-xs text-muted-foreground">
                  {earned
                    ? t('contributions.earned')
                    : t(`contributions.badges.${b.id}.how`, { value: Math.min(value, b.target), target: b.target })}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{t('contributions.note')}</p>
    </section>
  )
}
