import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { FEEDBACK_KINDS, FeedbackError, feedbackTone, fetchMyFeedback, readPrefill, submitFeedback } from '@/features/feedback/api'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { FeedbackKind } from '@/lib/database.types'
import { cn } from '@/lib/utils'

/** Send feedback to the moderators and read their answers. Private: only you and moderators see it. */
export function FeedbackPage() {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const client = useQueryClient()
  const [params] = useSearchParams()
  const [prefill] = useState(() => readPrefill(params))
  const [kind, setKind] = useState<FeedbackKind | null>(prefill.kind)
  const [body, setBody] = useState(() =>
    prefill.kind === 'wrong_channel' && prefill.about ? t('feedback.prefillChannel', { about: prefill.about }) : '',
  )
  const [problem, setProblem] = useState<'' | 'kind' | 'body'>('')
  const mine = useQuery({ queryKey: ['my-feedback'], queryFn: fetchMyFeedback })
  const send = useMutation({
    mutationFn: () =>
      submitFeedback({
        kind: kind!,
        body: body.trim(),
        page: prefill.page,
        channel: kind === 'wrong_channel' ? prefill.channel : null,
        issue: prefill.issue,
      }),
    onSuccess: () => {
      setBody('')
      setKind(null)
      void client.invalidateQueries({ queryKey: ['my-feedback'] })
    },
  })
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const length = body.trim().length
    if (!kind) return setProblem('kind')
    if (length < 10 || length > 2000) return setProblem('body')
    setProblem('')
    send.mutate()
  }

  return (
    <main id="main" className="m-rise mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('planned.feedback.title')}</h1>
      <p className="mt-2 max-w-[70ch] text-muted-foreground">{t('feedback.intro')}</p>

      <form className="mt-6 space-y-5 rounded-2xl border bg-card p-5 shadow-sm" onSubmit={submit} noValidate>
        <fieldset aria-describedby={problem === 'kind' ? 'kind-error' : undefined}>
          <legend className="font-semibold">{t('feedback.kindLegend')}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {FEEDBACK_KINDS.map((k) => (
              <label
                key={k}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  kind === k ? 'border-primary bg-accent' : 'hover:bg-secondary',
                )}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-1 accent-[var(--primary)]" />
                <span>
                  <span className="block font-medium">{t(`feedback.kinds.${k}.label`)}</span>
                  <span className="block text-sm text-muted-foreground">{t(`feedback.kinds.${k}.hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          {problem === 'kind' && <p id="kind-error" className="mt-2 text-sm text-red-800 dark:text-red-300">{t('feedback.chooseKind')}</p>}
        </fieldset>

        {prefill.page && (
          <p className="text-sm text-muted-foreground">
            {t('feedback.fromPage')} <Link className="underline" to={prefill.page}>{prefill.page}</Link>
          </p>
        )}

        <div className="space-y-1">
          <label htmlFor="feedback-body" className="font-semibold">{t('feedback.bodyLabel')}</label>
          <textarea
            id="feedback-body"
            className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2"
            maxLength={2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={problem === 'body'}
            aria-describedby="feedback-hint"
          />
          <p id="feedback-hint" className={cn('text-xs', problem === 'body' ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
            {t('feedback.bodyHint')}
          </p>
        </div>
        {send.isError && (
          <Notice tone="error">{t(`feedback.errors.${send.error instanceof FeedbackError ? send.error.kind : 'unknown'}`)}</Notice>
        )}
        {send.isSuccess && <Notice tone="success">{t('feedback.sent')}</Notice>}
        <Button type="submit" disabled={send.isPending}>{send.isPending ? t('feedback.sending') : t('feedback.send')}</Button>
      </form>

      <section aria-labelledby="mine-title" className="mt-10">
        <h2 id="mine-title" className="text-xl font-semibold">{t('feedback.mineTitle')}</h2>
        {mine.isPending && <p role="status" className="mt-2">{t('common.loading')}</p>}
        {mine.isError && <div className="mt-2"><Notice tone="error">{t('feedback.loadError')}</Notice></div>}
        {mine.data?.length === 0 && <p className="mt-2 text-muted-foreground">{t('feedback.mineEmpty')}</p>}
        {mine.data && mine.data.length > 0 && (
          <ul className="mt-3 space-y-3">
            {mine.data.map((f) => (
              <li key={f.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    {t(`feedback.kinds.${f.kind}.label`)}, {formatDate(f.created_at, lang)}
                    {f.channel_authority && <> · {f.channel_authority}</>}
                  </p>
                  <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', feedbackTone[f.status])}>
                    {t(`feedback.status.${f.status}`)}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line break-words">{f.body}</p>
                {f.reply && (
                  <div className="mt-3 rounded-lg bg-secondary p-3 text-sm">
                    <p className="font-medium">{t('feedback.replyFrom', { date: formatDate(f.replied_at!, lang) })}</p>
                    <p className="mt-1 whitespace-pre-line break-words">{f.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
