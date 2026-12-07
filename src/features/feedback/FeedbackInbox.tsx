import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { displayNumber } from '@/features/complaints/message'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { FeedbackQueueItem, FeedbackStatus } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { answerFeedback, FEEDBACK_STATUSES, FeedbackError, feedbackTone, fetchFeedbackQueue } from './api'

function Item({ f, onDone }: { f: FeedbackQueueItem; onDone: () => void }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const id = useId()
  const [reply, setReply] = useState(f.reply ?? '')
  const [tooShort, setTooShort] = useState(false)
  const answer = useMutation({
    mutationFn: (status: Exclude<FeedbackStatus, 'new'>) => answerFeedback(f.id, status, reply.trim() || null),
    onSuccess: onDone,
  })
  const decide = (status: Exclude<FeedbackStatus, 'new'>) => {
    const length = reply.trim().length
    if (length > 0 && (length < 3 || length > 1000)) return setTooShort(true)
    setTooShort(false)
    answer.mutate(status)
  }
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t(`feedback.kinds.${f.kind}.label`)}, {f.sender_name ?? t('moderation.deletedAccount')}, {formatDate(f.created_at, lang)}
        </p>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', feedbackTone[f.status])}>{t(`feedback.status.${f.status}`)}</span>
      </div>
      <p className="mt-2 whitespace-pre-line break-words">{f.body}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {f.page && <Link className="underline" to={f.page}>{t('feedback.inbox.sentFrom', { page: f.page })}</Link>}
        {f.issue_id && <Link className="underline" to={`/issues/${f.issue_id}`}>{t('feedback.inbox.openIssue')}</Link>}
      </div>
      {f.channel_authority && f.channel_kind && f.channel_value && (
        <div className="mt-3 rounded-lg bg-secondary p-3 text-sm">
          <p className="font-medium">{t('feedback.inbox.channel')}</p>
          <p>
            {f.channel_authority}: {t(`complaints.kinds.${f.channel_kind}`)} {displayNumber(f.channel_kind, f.channel_value)}
          </p>
          <p className="text-muted-foreground">
            {t('complaints.checked', { date: formatDate(f.channel_checked!, lang) })}{' '}
            <a className="inline-flex items-center gap-1 underline" href={f.channel_source!} target="_blank" rel="noreferrer noopener">
              {t('complaints.source')}
              <ExternalLink aria-hidden className="size-3" />
            </a>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t('feedback.inbox.channelHow')}</p>
        </div>
      )}
      <div className="mt-3 space-y-1">
        <label htmlFor={`${id}-reply`} className="text-sm font-medium">{t('feedback.inbox.reply')}</label>
        <textarea
          id={`${id}-reply`}
          className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          maxLength={1000}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          aria-invalid={tooShort}
          aria-describedby={`${id}-hint`}
        />
        <p id={`${id}-hint`} className={cn('text-xs', tooShort ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>{t('feedback.inbox.replyHint')}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {(['planned', 'done', 'declined'] as const).map((s) => (
          <Button key={s} size="sm" variant={s === 'declined' ? 'outline' : 'default'} disabled={answer.isPending} onClick={() => decide(s)}>
            {t(`feedback.inbox.mark.${s}`)}
          </Button>
        ))}
      </div>
      {answer.isError && (
        <div className="mt-2">
          <Notice tone="error">{t(`feedback.errors.${answer.error instanceof FeedbackError ? answer.error.kind : 'unknown'}`)}</Notice>
        </div>
      )}
    </li>
  )
}

/** Moderators read feedback, answer it, and mark it planned, done or declined. The sender is told. */
export function FeedbackInbox() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [status, setStatus] = useState<FeedbackStatus>('new')
  const list = useQuery({ queryKey: ['feedback-queue', status], queryFn: () => fetchFeedbackQueue(status) })
  const [saved, setSaved] = useState(false)
  const onDone = () => {
    setSaved(true)
    void client.invalidateQueries({ queryKey: ['feedback-queue'] })
  }
  return (
    <div className="space-y-3">
      <div role="group" aria-label={t('feedback.inbox.filter')} className="inline-flex flex-wrap gap-1 rounded-full border bg-card p-1">
        {FEEDBACK_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => {
              setStatus(s)
              setSaved(false)
            }}
            className={cn('rounded-full px-3 py-1 text-sm', status === s ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary')}
          >
            {t(`feedback.status.${s}`)}
          </button>
        ))}
      </div>
      {saved && <Notice tone="success">{t('feedback.inbox.saved')}</Notice>}
      {list.isPending && <p role="status">{t('common.loading')}</p>}
      {list.isError && <Notice tone="error">{t('feedback.loadError')}</Notice>}
      {list.data?.length === 0 && <p className="text-muted-foreground">{t('feedback.inbox.empty')}</p>}
      {list.data && list.data.length > 0 && (
        <ul className="space-y-3">
          {list.data.map((f) => (
            <Item key={f.id} f={f} onDone={onDone} />
          ))}
        </ul>
      )}
    </div>
  )
}
