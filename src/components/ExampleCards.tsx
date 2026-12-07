import { useTranslation } from 'react-i18next'
import { categoryIcons } from '@/features/map/categoryIcons'
import { severityColor } from '@/features/issues/categories'
import type { IssueCategory } from '@/lib/database.types'
import { cn } from '@/lib/utils'

type Sample = {
  category: IssueCategory
  severity: number
  status: 'APPROVED' | 'IN_PROGRESS' | 'RESOLVED'
  className: string
}

const samples: Sample[] = [
  { category: 'pothole', severity: 4, status: 'APPROVED', className: 'left-0 top-0 rotate-[-3deg]' },
  { category: 'streetlight', severity: 2, status: 'IN_PROGRESS', className: 'left-8 top-[9.5rem] rotate-[2deg] sm:left-16' },
  { category: 'blocked_drain', severity: 3, status: 'RESOLVED', className: 'left-2 top-[19rem] rotate-[-1.5deg] sm:left-6' },
]

const statusTone = {
  APPROVED: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200',
  IN_PROGRESS: 'bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200',
  RESOLVED: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200',
} as const

/** Three overlapping sample report cards. Built from real labels and colours, clearly marked as an example. */
export function ExampleCards() {
  const { t } = useTranslation()
  return (
    <div className="relative mx-auto h-[28rem] w-full max-w-sm sm:max-w-md" role="group" aria-label={t('landing.example')}>
      {samples.map(({ category, severity, status, className }, index) => {
        const Icon = categoryIcons[category]
        return (
          <article
            key={category}
            style={{ '--i': index } as React.CSSProperties}
            className={cn(
              'example-card absolute w-[88%] rounded-2xl border bg-card p-4 shadow-xl shadow-primary/10 ring-1 ring-black/5',
              className,
            )}
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] border-white text-white shadow ring-1 ring-black/10"
                style={{ background: severityColor(severity) }}
              >
                <Icon size={20} strokeWidth={2.25} />
              </span>
              <div className="min-w-0">
                <h3 className="truncate font-semibold">{t(`category.${category}`)}</h3>
                <p className="text-sm text-muted-foreground">{t('severity.label', { n: severity })}</p>
              </div>
              <span className="ml-auto shrink-0 rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground">
                {t('landing.example')}
              </span>
            </div>
            <div aria-hidden className="mt-3 h-10 rounded-lg bg-gradient-to-br from-secondary via-accent to-secondary" />
            <p className={cn('mt-3 inline-block rounded-full px-2.5 py-1 text-xs font-medium', statusTone[status])}>
              {t(`status.${status}`)}
            </p>
          </article>
        )
      })}
    </div>
  )
}
