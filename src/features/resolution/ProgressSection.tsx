import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Clock, RotateCcw, Wrench, XCircle } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { useRoles } from '@/features/auth/useRoles'
import { signedPhotoUrls } from '@/features/reports/api'
import { PhotoPicker, type Photo } from '@/features/reports/PhotoPicker'
import { MAX_PHOTOS } from '@/features/reports/schemas'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { ClaimDecision, IssueDetail, ResolutionState, TimelineEvent } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import {
  claimResolution,
  classifyResolution,
  daysBetween,
  decideResolution,
  fetchResolution,
  fetchTimeline,
  markInProgress,
  OVERDUE_DAYS,
  recordEscalation,
  voteResolution,
} from './api'
import { Timeline } from './Timeline'

const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm'
const openStatuses = ['APPROVED', 'IN_PROGRESS', 'RECURRING']

function ErrorNotice({ error }: { error: unknown }) {
  const { t } = useTranslation()
  if (!error) return null
  return <Notice tone="error">{t(`resolution.errors.${classifyResolution(error)}`)}</Notice>
}

/** One line that says where the issue stands, worked out from its timeline. */
function Summary({ issue, events }: { issue: IssueDetail; events: TimelineEvent[] }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const recurrences = events.filter((e) => e.kind === 'recurred').length
  const resolved = [...events].reverse().find((e) => e.kind === 'resolution_confirmed')
  const opened = events.find((e) => e.kind === 'approved')?.created_at ?? issue.created_at
  const days = daysBetween(opened)
  const open = issue.status !== 'RESOLVED'
  return (
    <div className="flex flex-wrap gap-2">
      {open ? (
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm', days >= OVERDUE_DAYS ? 'bg-red-100 dark:bg-red-950 text-red-900 dark:text-red-200' : 'bg-secondary')}>
          <Clock aria-hidden className="size-4" />
          {days >= OVERDUE_DAYS ? t('resolution.overdue', { n: days }) : t('resolution.openFor', { n: days })}
        </span>
      ) : (
        resolved && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950 px-3 py-1 text-sm text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 aria-hidden className="size-4" />
            {t('resolution.resolvedOn', { date: formatDate(resolved.created_at, lang), n: daysBetween(opened, new Date(resolved.created_at)) })}
          </span>
        )
      )}
      {recurrences > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 dark:bg-red-950 px-3 py-1 text-sm text-red-900 dark:text-red-200">
          <RotateCcw aria-hidden className="size-4" />
          {t('resolution.cameBack', { n: recurrences })}
        </span>
      )}
    </div>
  )
}

function VerifyPanel({ issue, state, photos, signedIn, onChanged }: {
  issue: IssueDetail
  state: ResolutionState
  photos: Record<string, string> | undefined
  signedIn: boolean
  onChanged: () => void
}) {
  const { t } = useTranslation()
  const vote = useMutation({ mutationFn: (fixed: boolean) => voteResolution(issue.id, fixed), onSuccess: onChanged })
  const progress = Math.min(state.fixed_votes, state.needed)
  return (
    <div className="space-y-3 rounded-2xl border-2 border-violet-300 bg-violet-50 p-4 text-violet-950">
      <p className="flex items-center gap-2 font-semibold">
        <Wrench aria-hidden className="size-5" />
        {t('resolution.claimedBy', { who: t(`history.roles.${state.claimant_role}`), date: formatDate(state.created_at, currentLanguage()) })}
      </p>
      {state.note && <p className="text-sm whitespace-pre-line break-words">{state.note}</p>}
      {state.image_paths.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto">
          {state.image_paths.map((path, i) => (
            <li key={path} className="shrink-0">
              {photos?.[path] ? (
                <img src={photos[path]} alt={t('history.afterPhotoAlt', { n: i + 1, title: issue.title })} className="h-36 w-48 rounded-lg border object-cover" />
              ) : (
                <span className="flex h-36 w-48 items-center justify-center rounded-lg border bg-white text-sm">{t('myReports.photoLoading')}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="text-sm" aria-live="polite">
          {t('resolution.confirmations', { n: state.fixed_votes, needed: state.needed, no: state.not_fixed_votes })}
        </p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white" aria-hidden>
          <div className="h-full rounded-full bg-violet-600 transition-[width]" style={{ width: `${(progress / state.needed) * 100}%` }} />
        </div>
        <p className="mt-1 text-xs">{issue.is_mine ? t('resolution.reporterDecides') : t('resolution.rule', { needed: state.needed })}</p>
      </div>
      {state.is_my_claim ? (
        <p className="text-sm font-medium">{t('resolution.yourClaim')}</p>
      ) : signedIn ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">{issue.is_mine ? t('resolution.askReporter') : t('resolution.ask')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={state.my_vote === true ? 'default' : 'outline'}
              aria-pressed={state.my_vote === true}
              disabled={vote.isPending}
              onClick={() => vote.mutate(true)}
            >
              <CheckCircle2 aria-hidden className="size-4" />
              {t('resolution.yesFixed')}
            </Button>
            <Button
              variant={state.my_vote === false ? 'default' : 'outline'}
              aria-pressed={state.my_vote === false}
              disabled={vote.isPending}
              onClick={() => vote.mutate(false)}
            >
              <XCircle aria-hidden className="size-4" />
              {t('resolution.notFixed')}
            </Button>
          </div>
          {state.my_vote !== null && <p className="text-xs">{t('resolution.canChange')}</p>}
          <ErrorNotice error={vote.error} />
        </div>
      ) : null}
    </div>
  )
}

function ClaimForm({ issue, onChanged }: { issue: IssueDetail; onChanged: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<'photo' | 'note' | null>(null)
  const send = useMutation({
    mutationFn: () => claimResolution(issue.id, note, photos),
    onSuccess: () => {
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      setPhotos([])
      setNote('')
      setOpen(false)
      onChanged()
    },
  })

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Wrench aria-hidden className="size-4" />
        {t('resolution.claimOpen')}
      </Button>
    )
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const length = note.trim().length
    if (photos.length === 0) return setProblem('photo')
    if (length > 0 && (length < 3 || length > 500)) return setProblem('note')
    setProblem(null)
    send.mutate()
  }
  return (
    <form className="space-y-3 rounded-2xl border bg-card p-4" onSubmit={submit} noValidate aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="font-semibold">{t('resolution.claimTitle')}</h3>
      <p className="text-sm text-muted-foreground">{t('resolution.claimIntro')}</p>
      <PhotoPicker photos={photos} onChange={setPhotos} label={t('resolution.photosLabel', { max: MAX_PHOTOS })} />
      {problem === 'photo' && <p className="text-sm text-red-800 dark:text-red-300" role="alert">{t('resolution.photoRequired')}</p>}
      <div>
        <label htmlFor={`${id}-note`} className="text-sm font-medium">{t('resolution.claimNote')}</label>
        <textarea id={`${id}-note`} className={cn(field, 'min-h-20')} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={problem === 'note'} />
        {problem === 'note' && <p className="text-sm text-red-800 dark:text-red-300" role="alert">{t('resolution.noteLength')}</p>}
      </div>
      <ErrorNotice error={send.error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={send.isPending}>{send.isPending ? t('resolution.sending') : t('resolution.claimSend')}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function ModeratorTools({ issue, pending, onChanged }: { issue: IssueDetail; pending: boolean; onChanged: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [mode, setMode] = useState<'none' | 'progress' | 'escalate' | 'decide'>('none')
  const [note, setNote] = useState('')
  const [authority, setAuthority] = useState('')
  const [reference, setReference] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const finish = (key: string) => {
    setMode('none')
    setNote('')
    setAuthority('')
    setReference('')
    setDone(key)
    onChanged()
  }
  const progress = useMutation({ mutationFn: () => markInProgress(issue.id, note), onSuccess: () => finish('resolution.mod.progressDone') })
  const escalate = useMutation({ mutationFn: () => recordEscalation(issue.id, authority, reference, note), onSuccess: () => finish('resolution.mod.escalateDone') })
  const decide = useMutation({ mutationFn: (d: ClaimDecision) => decideResolution(issue.id, d, note), onSuccess: () => finish('resolution.mod.decideDone') })
  const busy = progress.isPending || escalate.isPending || decide.isPending
  const noteOk = (required: boolean) => {
    const n = note.trim().length
    return required ? n >= 3 && n <= 500 : n === 0 || (n >= 3 && n <= 500)
  }
  const choose = (next: typeof mode) => {
    setMode(next)
    setInvalid(false)
    setDone(null)
  }
  const resolved = issue.status === 'RESOLVED'

  return (
    <section aria-labelledby={`${id}-mod`} className="space-y-3 rounded-2xl border border-dashed p-4">
      <h3 id={`${id}-mod`} className="text-sm font-semibold">{t('resolution.mod.title')}</h3>
      {resolved ? (
        <p className="text-sm text-muted-foreground">{t('resolution.mod.resolved')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(issue.status === 'APPROVED' || issue.status === 'RECURRING') && (
            <Button size="sm" variant={mode === 'progress' ? 'default' : 'outline'} onClick={() => choose('progress')}>{t('resolution.mod.progress')}</Button>
          )}
          <Button size="sm" variant={mode === 'escalate' ? 'default' : 'outline'} onClick={() => choose('escalate')}>{t('resolution.mod.escalate')}</Button>
          {pending && (
            <Button size="sm" variant={mode === 'decide' ? 'default' : 'outline'} onClick={() => choose('decide')}>{t('resolution.mod.decide')}</Button>
          )}
        </div>
      )}
      {done && <Notice tone="success">{t(done)}</Notice>}
      {mode !== 'none' && (
        <div className="space-y-2">
          {mode === 'escalate' && (
            <>
              <p className="text-xs text-muted-foreground">{t('resolution.mod.escalateHint')}</p>
              <label htmlFor={`${id}-auth`} className="text-sm font-medium">{t('resolution.mod.authority')}</label>
              <input id={`${id}-auth`} className={field} maxLength={100} value={authority} onChange={(e) => setAuthority(e.target.value)} aria-invalid={invalid && authority.trim().length < 2} />
              <label htmlFor={`${id}-ref`} className="text-sm font-medium">{t('resolution.mod.reference')}</label>
              <input id={`${id}-ref`} className={field} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} />
            </>
          )}
          <label htmlFor={`${id}-note`} className="text-sm font-medium">
            {mode === 'decide' ? t('resolution.mod.reason') : t('resolution.mod.note')}
          </label>
          <textarea id={`${id}-note`} className={cn(field, 'min-h-16')} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={invalid} />
          <p className="text-xs text-muted-foreground">{mode === 'decide' ? t('resolution.mod.reasonHint') : t('resolution.mod.noteHint')}</p>
          {invalid && <p className="text-sm text-red-800 dark:text-red-300" role="alert">{t('resolution.mod.invalid')}</p>}
          <div className="flex flex-wrap gap-2">
            {mode === 'progress' && (
              <Button size="sm" disabled={busy} onClick={() => (noteOk(false) ? progress.mutate() : setInvalid(true))}>{t('resolution.mod.progressSave')}</Button>
            )}
            {mode === 'escalate' && (
              <Button size="sm" disabled={busy} onClick={() => (noteOk(false) && authority.trim().length >= 2 ? escalate.mutate() : setInvalid(true))}>
                {t('resolution.mod.escalateSave')}
              </Button>
            )}
            {mode === 'decide' &&
              (['confirm', 'dispute', 'remove'] as const).map((d) => (
                <Button key={d} size="sm" variant={d === 'remove' ? 'destructive' : 'outline'} disabled={busy} onClick={() => (noteOk(true) ? decide.mutate(d) : setInvalid(true))}>
                  {t(`resolution.mod.decisions.${d}`)}
                </Button>
              ))}
            <Button size="sm" variant="ghost" onClick={() => choose('none')}>{t('common.cancel')}</Button>
          </div>
          <ErrorNotice error={progress.error ?? escalate.error ?? decide.error} />
        </div>
      )}
    </section>
  )
}

/** Where the issue stands: confirmations, actions and its full history. */
export function ProgressSection({ issue, signedIn, onChanged }: { issue: IssueDetail; signedIn: boolean; onChanged: () => void }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { isModerator } = useRoles()
  const timeline = useQuery({ queryKey: ['timeline', issue.id, issue.status], queryFn: () => fetchTimeline(issue.id) })
  const pending = issue.status === 'RESOLUTION_PENDING_VERIFICATION'
  const resolution = useQuery({ queryKey: ['resolution', issue.id, issue.status], queryFn: () => fetchResolution(issue.id), enabled: pending })
  const paths = [...(timeline.data ?? []).flatMap((e) => e.image_paths), ...(resolution.data?.image_paths ?? [])]
  const photos = useQuery({ queryKey: ['after-photos', paths], queryFn: () => signedPhotoUrls([...new Set(paths)]), enabled: paths.length > 0, staleTime: 5 * 60_000 })

  const changed = () => {
    void client.invalidateQueries({ queryKey: ['timeline', issue.id] })
    void client.invalidateQueries({ queryKey: ['resolution', issue.id] })
    onChanged()
  }

  return (
    <section className="mt-8 space-y-4" aria-labelledby="progress-title">
      <h2 id="progress-title" className="text-xl font-semibold">{t('resolution.title')}</h2>
      {timeline.data && <Summary issue={issue} events={timeline.data} />}

      {pending && resolution.data && (
        <VerifyPanel issue={issue} state={resolution.data} photos={photos.data} signedIn={signedIn} onChanged={changed} />
      )}
      {pending && resolution.isError && <Notice tone="error">{t('resolution.loadError')}</Notice>}
      {openStatuses.includes(issue.status) && signedIn && <ClaimForm issue={issue} onChanged={changed} />}
      {issue.status === 'RESOLVED' && (
        <p className="text-sm">
          {t('resolution.isItBack')}{' '}
          <Link
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'ml-1')}
            to="/report"
            state={{ again: { lat: issue.lat, lng: issue.lng, category: issue.category } }}
          >
            {t('resolution.reportAgain')}
          </Link>
        </p>
      )}
      {isModerator && <ModeratorTools issue={issue} pending={pending} onChanged={changed} />}

      <h3 className="pt-2 font-semibold">{t('history.title')}</h3>
      {timeline.isPending && <p role="status">{t('common.loading')}</p>}
      {timeline.isError && <Notice tone="error">{t('resolution.loadError')}</Notice>}
      {timeline.data && <Timeline events={timeline.data} photos={photos.data} title={issue.title} />}
    </section>
  )
}
