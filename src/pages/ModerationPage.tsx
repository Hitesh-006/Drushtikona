import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Megaphone, ShieldCheck, ThumbsUp } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { useRoles } from '@/features/auth/useRoles'
import { CategoryDisc, StatusChip } from '@/features/issues/IssueBadges'
import { categories, formatDistance } from '@/features/issues/categories'
import {
  fetchDuplicates,
  fetchHistory,
  fetchQueue,
  moderate,
  ModerationError,
  type DecisionInput,
} from '@/features/moderation/api'
import { FeedbackInbox } from '@/features/feedback/FeedbackInbox'
import { signedPhotoUrls } from '@/features/reports/api'
import { CommunityError, fetchFlagged, moderateComment } from '@/features/community/api'
import { daysBetween, fetchFollowup, OVERDUE_DAYS } from '@/features/resolution/api'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { FlaggedComment, IssueCategory, QueueItem } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const reasons = ['notCivic', 'unclear', 'duplicate', 'personal', 'outside'] as const

const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm'

function ReviewCard({ item, photos, onDone }: { item: QueueItem; photos: Record<string, string> | undefined; onDone: (key: string) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [category, setCategory] = useState<IssueCategory>(item.category)
  const [severity, setSeverity] = useState<number | null>(item.severity)
  const [mode, setMode] = useState<'idle' | 'reject'>('idle')
  const [note, setNote] = useState('')
  const [duplicateOf, setDuplicateOf] = useState<string | null>(null)
  const [noteError, setNoteError] = useState(false)

  const duplicates = useQuery({ queryKey: ['duplicates', item.id], queryFn: () => fetchDuplicates(item.id) })
  const decide = useMutation({
    mutationFn: (input: DecisionInput) => moderate(input),
    onSuccess: (_, input) => onDone(input.decision === 'approve' ? 'moderation.approved' : 'moderation.rejected'),
  })
  const failure = decide.error instanceof ModerationError ? decide.error.kind : decide.error ? 'unknown' : null

  const reject = () => {
    if (note.trim().length < 3) {
      setNoteError(true)
      return
    }
    setNoteError(false)
    decide.mutate({ issueId: item.id, decision: 'reject', note, duplicateOf })
  }

  return (
    <li className="overflow-hidden rounded-2xl border bg-card shadow-sm" aria-labelledby={`${id}-title`}>
      {item.image_paths.length > 0 && (
        <ul className="flex gap-1 overflow-x-auto bg-secondary">
          {item.image_paths.map((path, i) => (
            <li key={path} className="shrink-0">
              {photos?.[path] ? (
                <img
                  src={photos[path]}
                  alt={t('myReports.photoAlt', { n: i + 1, title: item.title })}
                  className="h-44 w-auto max-w-[18rem] object-cover"
                />
              ) : (
                <span className="flex h-44 w-44 items-center justify-center text-sm text-muted-foreground">
                  {t('myReports.photoLoading')}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <CategoryDisc category={item.category} severity={item.severity} />
          <div className="min-w-0 flex-1">
            <h2 id={`${id}-title`} className="text-lg leading-tight font-semibold">
              {item.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('moderation.meta', {
                category: t(`category.${item.category}`),
                severity: item.severity === null ? t('severity.notRated') : t('severity.label', { n: item.severity }),
                date: formatDate(item.created_at, currentLanguage()),
              })}
            </p>
          </div>
        </div>
        {item.description && <p className="whitespace-pre-line text-sm">{item.description}</p>}
        {item.place_label && <p className="text-sm">{t('myReports.landmark', { place: item.place_label })}</p>}
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span>{t('myReports.pin', { latitude: item.lat.toFixed(5), longitude: item.lng.toFixed(5) })}</span>
          <a
            className="inline-flex items-center gap-1 underline"
            href={`https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lng}#map=18/${item.lat}/${item.lng}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            {t('moderation.openMap')}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </p>
        <p className="text-sm">
          {t('moderation.reporter', {
            name: item.reporter_name ?? t('moderation.deletedAccount'),
            approved: item.reporter_approved,
            rejected: item.reporter_rejected,
          })}
        </p>

        <section aria-label={t('moderation.duplicatesTitle')} className="rounded-xl border bg-background p-3">
          <h3 className="text-sm font-semibold">{t('moderation.duplicatesTitle')}</h3>
          {duplicates.isPending && <p className="mt-1 text-sm" role="status">{t('common.loading')}</p>}
          {duplicates.isError && <p className="mt-1 text-sm text-red-800 dark:text-red-300">{t('moderation.duplicatesError')}</p>}
          {duplicates.data?.length === 0 && <p className="mt-1 text-sm text-muted-foreground">{t('moderation.noDuplicates')}</p>}
          {duplicates.data && duplicates.data.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {duplicates.data.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{d.title}</span>
                  <span className="text-muted-foreground">
                    {t(`category.${d.category}`)},{' '}
                    {formatDistance(d.distance_m, { m: t('common.mUnit'), km: t('common.kmUnit') })}
                  </span>
                  <StatusChip status={d.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {mode === 'idle' ? (
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
            <div>
              <label htmlFor={`${id}-cat`} className="text-sm font-medium">{t('moderation.category')}</label>
              <select id={`${id}-cat`} className={field} value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
                {categories.map((c) => (
                  <option key={c} value={c}>{t(`category.${c}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-sev`} className="text-sm font-medium">{t('moderation.severity')}</label>
              <select
                id={`${id}-sev`}
                className={field}
                value={severity ?? ''}
                onChange={(e) => setSeverity(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">{t('severity.notRated')}</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{t('severity.label', { n })}</option>
                ))}
              </select>
            </div>
            <Button
              disabled={decide.isPending}
              onClick={() => decide.mutate({ issueId: item.id, decision: 'approve', category, severity, note: '' })}
            >
              {t('moderation.approve')}
            </Button>
            <Button variant="outline" disabled={decide.isPending} onClick={() => setMode('reject')}>
              {t('moderation.reject')}
            </Button>
          </div>
        ) : (
          <fieldset className="space-y-3 rounded-xl border p-3">
            <legend className="px-1 text-sm font-semibold">{t('moderation.rejectTitle')}</legend>
            <div className="flex flex-wrap gap-2">
              {reasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="rounded-full border px-3 py-1 text-sm hover:bg-accent"
                  onClick={() => setNote(t(`moderation.reasons.${r}`))}
                >
                  {t(`moderation.reasonLabels.${r}`)}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor={`${id}-note`} className="text-sm font-medium">{t('moderation.noteLabel')}</label>
              <textarea
                id={`${id}-note`}
                className={cn(field, 'min-h-20')}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-invalid={noteError}
                aria-describedby={`${id}-note-hint`}
              />
              <p id={`${id}-note-hint`} className={cn('text-xs', noteError ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
                {noteError ? t('moderation.noteRequired') : t('moderation.noteHint')}
              </p>
            </div>
            {duplicates.data && duplicates.data.length > 0 && (
              <div>
                <label htmlFor={`${id}-dup`} className="text-sm font-medium">{t('moderation.duplicateOf')}</label>
                <select id={`${id}-dup`} className={field} value={duplicateOf ?? ''} onChange={(e) => setDuplicateOf(e.target.value || null)}>
                  <option value="">{t('moderation.notDuplicate')}</option>
                  {duplicates.data
                    .filter((d) => d.status !== 'RESOLVED')
                    .map((d) => (
                      <option key={d.id} value={d.id}>{d.title}</option>
                    ))}
                </select>
                {duplicates.data.some((d) => d.status === 'RESOLVED') && (
                  <p className="mt-1 text-xs text-muted-foreground">{t('moderation.resolvedNotDuplicate')}</p>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={decide.isPending} onClick={reject}>
                {t('moderation.confirmReject')}
              </Button>
              <Button variant="outline" disabled={decide.isPending} onClick={() => setMode('idle')}>
                {t('moderation.cancel')}
              </Button>
            </div>
          </fieldset>
        )}
        {failure && <Notice tone="error">{t(`moderation.errors.${failure}`)}</Notice>}
      </div>
    </li>
  )
}

function FlaggedItem({ item, onDone }: { item: FlaggedComment; onDone: (key: string) => void }) {
  const { t } = useTranslation()
  const decide = useMutation({
    mutationFn: (decision: 'hide' | 'keep') => moderateComment(item.id, decision),
    onSuccess: (_, decision) => onDone(decision === 'hide' ? 'moderation.commentHidden' : 'moderation.commentKept'),
  })
  const kind = decide.error instanceof CommunityError ? decide.error.kind : 'unknown'
  return (
    <li className="rounded-2xl border bg-card p-4 shadow-sm">
      <p className="text-sm text-muted-foreground">
        {t('moderation.flagMeta', { name: item.author_name || t('moderation.deletedAccount'), n: item.flag_count })}{' '}
        <a className="underline" href={`/issues/${item.issue_id}`} target="_blank" rel="noreferrer">{item.issue_title}</a>
      </p>
      <p className="mt-2 whitespace-pre-line break-words">{item.body}</p>
      <p className="mt-2 text-sm">
        {t('moderation.flagReasonsLabel')} {item.reasons.map((r) => t(`issue.flagReasons.${r}`)).join(', ')}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="destructive" disabled={decide.isPending} onClick={() => decide.mutate('hide')}>
          {t('moderation.hideComment')}
        </Button>
        <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate('keep')}>
          {t('moderation.keepComment')}
        </Button>
      </div>
      {decide.isError && <div className="mt-2"><Notice tone="error">{t(`issue.errors.${kind}`)}</Notice></div>}
    </li>
  )
}

export function ModerationPage() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { isModerator, isPending: rolesPending, isError: rolesError } = useRoles()
  const [tab, setTab] = useState<'queue' | 'comments' | 'followup' | 'feedback' | 'history'>('queue')
  const [done, setDone] = useState<string | null>(null)

  const queue = useQuery({ queryKey: ['moderation-queue'], queryFn: fetchQueue, enabled: isModerator })
  const flagged = useQuery({ queryKey: ['flagged-comments'], queryFn: fetchFlagged, enabled: isModerator })
  const history = useQuery({ queryKey: ['moderation-history'], queryFn: fetchHistory, enabled: isModerator && tab === 'history' })
  const followup = useQuery({ queryKey: ['followup'], queryFn: fetchFollowup, enabled: isModerator && tab === 'followup' })
  const paths = queue.data?.flatMap((i) => i.image_paths) ?? []
  const photos = useQuery({
    queryKey: ['moderation-photos', paths],
    queryFn: () => signedPhotoUrls(paths),
    enabled: paths.length > 0,
    staleTime: 5 * 60_000,
  })

  const onDone = (key: string) => {
    setDone(key)
    void client.invalidateQueries({ queryKey: ['moderation-queue'] })
    void client.invalidateQueries({ queryKey: ['moderation-history'] })
    void client.invalidateQueries({ queryKey: ['flagged-comments'] })
  }

  if (rolesPending) return <p className="p-8" role="status">{t('common.loading')}</p>
  if (rolesError) return <main id="main" className="p-8"><Notice tone="error">{t('moderation.rolesError')}</Notice></main>
  if (!isModerator) {
    return (
      <main id="main" className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight">{t('moderation.title')}</h1>
        <p className="mt-3">{t('moderation.notAllowed')}</p>
      </main>
    )
  }

  return (
    <main id="main" className="m-fade mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
        <ShieldCheck aria-hidden className="size-7 text-primary" />
        {t('moderation.title')}
      </h1>
      <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{t('moderation.intro')}</p>

      <div role="tablist" aria-label={t('moderation.title')} className="mt-5 inline-flex max-w-full overflow-x-auto rounded-full border bg-card p-1">
        {(['queue', 'comments', 'followup', 'feedback', 'history'] as const).map((key) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap',
              tab === key ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
            )}
          >
            {key === 'queue'
              ? t('moderation.queueTab', { n: queue.data?.length ?? 0 })
              : key === 'comments'
                ? t('moderation.commentsTab', { n: flagged.data?.length ?? 0 })
                : key === 'followup'
                  ? t('moderation.followupTab')
                  : key === 'feedback'
                    ? t('moderation.feedbackTab')
                    : t('moderation.historyTab')}
          </button>
        ))}
      </div>

      {done && <div className="mt-4"><Notice tone="success">{t(done)}</Notice></div>}

      {tab === 'queue' && (
        <section role="tabpanel" className="mt-5">
          {queue.isPending && <p role="status">{t('common.loading')}</p>}
          {queue.isError && (
            <div className="space-y-3">
              <Notice tone="error">{t('moderation.loadError')}</Notice>
              <Button variant="outline" onClick={() => queue.refetch()}>{t('common.tryAgain')}</Button>
            </div>
          )}
          {photos.isError && <Notice tone="error">{t('myReports.photosError')}</Notice>}
          {queue.data?.length === 0 && <p className="rounded-2xl border bg-card p-6 text-center">{t('moderation.empty')}</p>}
          {queue.data && queue.data.length > 0 && (
            <ul className="m-pop space-y-5">
              {queue.data.map((item) => (
                <ReviewCard key={item.id} item={item} photos={photos.data} onDone={onDone} />
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'comments' && (
        <section role="tabpanel" className="mt-5">
          {flagged.isPending && <p role="status">{t('common.loading')}</p>}
          {flagged.isError && <Notice tone="error">{t('moderation.loadError')}</Notice>}
          {flagged.data?.length === 0 && <p className="rounded-2xl border bg-card p-6 text-center">{t('moderation.noFlagged')}</p>}
          {flagged.data && flagged.data.length > 0 && (
            <ul className="m-pop space-y-4">
              {flagged.data.map((item) => (
                <FlaggedItem key={item.id} item={item} onDone={onDone} />
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'followup' && (
        <section role="tabpanel" className="mt-5 space-y-3">
          <p className="max-w-[70ch] text-sm text-muted-foreground">{t('moderation.followupIntro', { n: OVERDUE_DAYS })}</p>
          {followup.isPending && <p role="status">{t('common.loading')}</p>}
          {followup.isError && <Notice tone="error">{t('moderation.loadError')}</Notice>}
          {followup.data?.length === 0 && <p className="rounded-2xl border bg-card p-6 text-center">{t('moderation.followupEmpty')}</p>}
          {followup.data && followup.data.length > 0 && (
            <ul className="m-slide space-y-2">
              {followup.data.map((f) => {
                const days = daysBetween(f.open_since)
                const quiet = daysBetween(f.last_action_at)
                return (
                  <li key={f.id} className="rounded-xl border bg-card px-3 py-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <CategoryDisc category={f.category} severity={f.severity} size={30} />
                      <Link className="min-w-0 flex-1 font-medium underline" to={`/issues/${f.id}`}>{f.title}</Link>
                      <StatusChip status={f.status} />
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                      <span className={cn(days >= OVERDUE_DAYS && 'font-medium text-red-800 dark:text-red-300')}>{t('moderation.openDays', { n: days })}</span>
                      <span>{t('moderation.quietDays', { n: quiet })}</span>
                      <span className="inline-flex items-center gap-1"><ThumbsUp aria-hidden className="size-3.5" />{f.support_count}</span>
                      <span className="inline-flex items-center gap-1"><Megaphone aria-hidden className="size-3.5" />{t('moderation.escalations', { n: f.escalation_count })}</span>
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {tab === 'feedback' && (
        <section role="tabpanel" className="mt-5">
          <FeedbackInbox />
        </section>
      )}

      {tab === 'history' && (
        <section role="tabpanel" className="mt-5">
          {history.isPending && <p role="status">{t('common.loading')}</p>}
          {history.isError && <Notice tone="error">{t('moderation.loadError')}</Notice>}
          {history.data?.length === 0 && <p>{t('moderation.historyEmpty')}</p>}
          {history.data && history.data.length > 0 && (
            <ul className="m-slide space-y-2">
              {history.data.map((d) => (
                <li key={d.id} className="rounded-xl border bg-card px-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryDisc category={d.category} severity={d.severity} size={30} />
                    <span className="min-w-0 flex-1 font-medium">{d.title}</span>
                    <StatusChip status={d.status} />
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {t('moderation.decidedBy', {
                      name: d.reviewer_name ?? t('moderation.deletedAccount'),
                      date: formatDate(d.reviewed_at, currentLanguage()),
                    })}
                    {d.moderation_note ? ` · ${d.moderation_note}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  )
}
