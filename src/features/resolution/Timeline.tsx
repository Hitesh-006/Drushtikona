import {
  CheckCircle2,
  CircleDot,
  Hammer,
  Megaphone,
  MessageSquareReply,
  Send,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  Undo2,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { TimelineEvent, TimelineKind } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const look: Record<TimelineKind, { icon: LucideIcon; tone: string }> = {
  reported: { icon: CircleDot, tone: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300' },
  approved: { icon: ShieldCheck, tone: 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300' },
  recurrence_of: { icon: RotateCcw, tone: 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300' },
  recurred: { icon: RotateCcw, tone: 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300' },
  in_progress: { icon: Hammer, tone: 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300' },
  escalated: { icon: Megaphone, tone: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200' },
  resolution_claimed: { icon: Wrench, tone: 'bg-violet-100 text-violet-800' },
  resolution_confirmed: { icon: CheckCircle2, tone: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300' },
  resolution_disputed: { icon: Undo2, tone: 'bg-orange-100 dark:bg-orange-950 text-orange-900 dark:text-orange-200' },
  resolution_removed: { icon: ShieldX, tone: 'bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200' },
  complaint_filed: { icon: Send, tone: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200' },
  complaint_updated: { icon: MessageSquareReply, tone: 'bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200' },
}

type Props = { events: TimelineEvent[]; photos: Record<string, string> | undefined; title: string }

/** The issue's public history. People appear only by role, never by name. */
export function Timeline({ events, photos, title }: Props) {
  const { t } = useTranslation()
  return (
    <ol className="relative ml-4 space-y-5 border-l-2 border-border pl-6">
      {events.map((e, index) => {
        const { icon: Icon, tone } = look[e.kind]
        return (
          <li key={`${e.kind}-${e.created_at}-${index}`} className="relative">
            <span
              aria-hidden
              className={cn('absolute top-0 -left-[2.3rem] flex size-8 items-center justify-center rounded-full ring-4 ring-background', tone)}
            >
              <Icon className="size-4" />
            </span>
            <p className="font-medium">
              {e.kind === 'complaint_updated' && e.detail ? t(`history.answers.${e.detail}`) : t(`history.kinds.${e.kind}`)}
            </p>
            <p className="text-sm text-muted-foreground">
              {t('history.byWhen', { who: t(`history.roles.${e.actor_role}`), date: formatDate(e.created_at, currentLanguage()) })}
            </p>
            {e.authority && e.kind === 'complaint_updated' && (
              <p className="mt-1 text-sm">
                {e.reference
                  ? t('history.complaintRef', { authority: e.authority, reference: e.reference })
                  : e.authority}
              </p>
            )}
            {e.authority && e.kind !== 'complaint_updated' && (
              <p className="mt-1 text-sm">
                {e.reference
                  ? t('history.escalatedRef', { authority: e.authority, reference: e.reference })
                  : t('history.escalatedTo', { authority: e.authority })}
              </p>
            )}
            {e.note && <p className="mt-1 text-sm whitespace-pre-line break-words">{e.note}</p>}
            {e.related_issue && (
              <Link className="mt-1 inline-block text-sm underline" to={`/issues/${e.related_issue}`}>
                {e.kind === 'recurred' ? t('history.openNewReport') : t('history.openEarlier')}
              </Link>
            )}
            {e.image_paths.length > 0 && (
              <ul className="mt-2 flex gap-2 overflow-x-auto">
                {e.image_paths.map((path, i) =>
                  photos?.[path] ? (
                    <li key={path} className="shrink-0">
                      <img src={photos[path]} alt={t('history.afterPhotoAlt', { n: i + 1, title })} className="h-24 w-32 rounded-lg border object-cover" />
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </li>
        )
      })}
    </ol>
  )
}
