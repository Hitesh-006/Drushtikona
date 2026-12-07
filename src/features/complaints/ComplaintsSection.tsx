import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Globe, Mail, MessageCircle, Phone, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { copyText } from '@/features/share/share'
import { currentLanguage, ensureLanguage, i18n } from '@/i18n'
import { formatDate } from '@/i18n/format'
import { languages, type LanguageCode } from '@/i18n/languages'
import type { ChannelKind, Complaint, ComplaintAnswer, FilingChannel, IssueDetail, IssuePlace } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import {
  ComplaintError,
  fetchComplaints,
  fetchFilingChannels,
  recordComplaint,
  REFERENCE_PATTERN,
  removeComplaint,
  todayInIndia,
  updateComplaint,
} from './api'
import { channelHref, complaintMessage, daysWaiting, displayNumber } from './message'

const field = 'h-9 w-full rounded-md border border-input bg-background px-3'
const kindIcon: Record<ChannelKind, LucideIcon> = { whatsapp: MessageCircle, phone: Phone, web: Globe, email: Mail }
const statusTone: Record<Complaint['status'], string> = {
  filed: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200',
  acknowledged: 'bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200',
  authority_closed: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200',
  rejected: 'bg-red-100 dark:bg-red-950 text-red-900 dark:text-red-200',
}
/** After two weeks without an answer, the wait is shown as a warning. */
const LONG_WAIT_DAYS = 14

function errorKey(error: unknown) {
  return `complaints.errors.${error instanceof ComplaintError ? error.kind : 'unknown'}`
}

function authorityName(c: Pick<FilingChannel, 'authority' | 'authority_local'>, lang: LanguageCode) {
  return lang === 'kn' && c.authority_local ? c.authority_local : c.authority
}

/** Opens the feedback form already filled in for this channel. */
function wrongChannelLink(channel: FilingChannel, issueId: string, about: string) {
  const params = new URLSearchParams({ kind: 'wrong_channel', channel: channel.id, issue: issueId, from: `/issues/${issueId}`, about })
  return `/feedback?${params.toString()}`
}

function ChannelCard({ channel, message, subject, issueId }: { channel: FilingChannel; message: string; subject: string; issueId: string }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const Icon = kindIcon[channel.kind]
  const number = displayNumber(channel.kind, channel.value)
  const action = {
    whatsapp: t('complaints.open.whatsapp', { number }),
    phone: t('complaints.open.phone', { number }),
    web: t('complaints.open.web'),
    email: t('complaints.open.email'),
  }[channel.kind]
  return (
    <li className="rounded-xl border bg-background p-3">
      <p className="font-medium">{authorityName(channel, lang)}</p>
      {channel.note_key && <p className="text-sm text-muted-foreground">{t(`complaints.notes.${channel.note_key}`)}</p>}
      <a
        className={cn(buttonVariants({ variant: channel.kind === 'whatsapp' ? 'default' : 'outline', size: 'sm' }), 'mt-2')}
        href={channelHref(channel.kind, channel.value, message, subject)}
        target={channel.kind === 'phone' ? undefined : '_blank'}
        rel="noreferrer noopener"
      >
        <Icon aria-hidden className="size-4" />
        {action}
      </a>
      <p className="mt-2 text-xs text-muted-foreground">
        {t('complaints.checked', { date: formatDate(channel.checked_on, lang) })}{' '}
        <a className="underline" href={channel.source_url} target="_blank" rel="noreferrer noopener">
          {t('complaints.source')}
        </a>{' '}
        <Link className="underline" to={wrongChannelLink(channel, issueId, `${authorityName(channel, lang)} (${t(`complaints.kinds.${channel.kind}`)} ${number})`)}>
          {t('complaints.reportWrong')}
        </Link>
      </p>
    </li>
  )
}

function ComplaintItem({ c, issueOpen, onChanged }: { c: Complaint; issueOpen: boolean; onChanged: () => void }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const update = useMutation({ mutationFn: (status: ComplaintAnswer) => updateComplaint(c.id, status), onSuccess: onChanged })
  const remove = useMutation({ mutationFn: () => removeComplaint(c.id), onSuccess: onChanged })
  const [confirmRemove, setConfirmRemove] = useState(false)
  const waiting = daysWaiting(c)
  return (
    <li className="rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{c.authority}</p>
          <p className="text-sm">
            {c.reference ? t('complaints.number', { reference: c.reference }) : t('complaints.noNumber')}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('complaints.filedBy', { who: t(`history.roles.${c.filer_role}`), date: formatDate(c.filed_on, lang) })}
          </p>
        </div>
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', statusTone[c.status])}>
          {t(`complaints.status.${c.status}`)}
        </span>
      </div>
      {waiting !== null && issueOpen && (
        <p className={cn('mt-2 text-sm', waiting >= LONG_WAIT_DAYS ? 'font-medium text-amber-900 dark:text-amber-200' : 'text-muted-foreground')}>
          {waiting === 0 ? t('complaints.waitingToday') : t('complaints.waiting', { n: waiting })}
        </p>
      )}
      {c.status === 'authority_closed' && issueOpen && (
        <p className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 p-2 text-sm text-amber-950 dark:text-amber-100">
          {c.reference ? t('complaints.closedButOpen', { reference: c.reference }) : t('complaints.closedButOpenNoRef')}
        </p>
      )}
      {c.is_mine && (
        <div className="mt-3 space-y-2">
          <p className="text-sm font-medium">{t('complaints.whatHappened')}</p>
          <div className="flex flex-wrap gap-2">
            {(['acknowledged', 'authority_closed', 'rejected'] as const).map((s) => (
              <Button
                key={s}
                size="sm"
                variant={c.status === s ? 'default' : 'outline'}
                aria-pressed={c.status === s}
                disabled={update.isPending || c.status === s}
                onClick={() => update.mutate(s)}
              >
                {t(`complaints.answers.${s}`)}
              </Button>
            ))}
            {confirmRemove ? (
              <>
                <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
                  {t('complaints.removeConfirm')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>{t('common.cancel')}</Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>{t('complaints.remove')}</Button>
            )}
          </div>
          {(update.isError || remove.isError) && <Notice tone="error">{t(errorKey(update.error ?? remove.error))}</Notice>}
        </div>
      )}
    </li>
  )
}

function RecordForm({ issueId, channels, onSaved }: { issueId: string; channels: FilingChannel[]; onSaved: () => void }) {
  const { t } = useTranslation()
  const lang = currentLanguage()
  const ids = useId()
  const today = todayInIndia()
  const [channel, setChannel] = useState(channels[0]?.id ?? 'other')
  const [authority, setAuthority] = useState('')
  const [reference, setReference] = useState('')
  const [filedOn, setFiledOn] = useState(today)
  const [problem, setProblem] = useState<'' | 'authority' | 'reference' | 'date'>('')
  const save = useMutation({
    mutationFn: () =>
      recordComplaint(issueId, {
        channel: channel === 'other' ? null : channel,
        authority: channel === 'other' ? authority.trim() : null,
        reference: reference.trim() || null,
        filedOn,
      }),
    onSuccess: () => {
      setReference('')
      setAuthority('')
      onSaved()
    },
  })
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const ref = reference.trim()
    if (channel === 'other' && (authority.trim().length < 2 || authority.trim().length > 100)) return setProblem('authority')
    if (ref && !REFERENCE_PATTERN.test(ref)) return setProblem('reference')
    if (!filedOn || filedOn > today) return setProblem('date')
    setProblem('')
    save.mutate()
  }
  return (
    <form className="space-y-3 rounded-xl border bg-background p-4" onSubmit={submit} noValidate>
      <h3 className="font-semibold">{t('complaints.recordTitle')}</h3>
      <p className="text-sm text-muted-foreground">{t('complaints.recordHint')}</p>
      <div className="space-y-1">
        <label htmlFor={`${ids}-where`} className="text-sm font-medium">{t('complaints.where')}</label>
        <select
          id={`${ids}-where`}
          className="h-9 w-full rounded-md border border-input bg-background px-2"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        >
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {t('complaints.channelOption', { authority: authorityName(c, lang), how: t(`complaints.kinds.${c.kind}`) })}
            </option>
          ))}
          <option value="other">{t('complaints.otherOffice')}</option>
        </select>
      </div>
      {channel === 'other' && (
        <div className="space-y-1">
          <label htmlFor={`${ids}-office`} className="text-sm font-medium">{t('complaints.officeName')}</label>
          <input
            className={field}
            id={`${ids}-office`}
            value={authority}
            maxLength={100}
            onChange={(e) => setAuthority(e.target.value)}
            aria-invalid={problem === 'authority'}
            aria-describedby={`${ids}-office-hint`}
          />
          <p id={`${ids}-office-hint`} className={cn('text-xs', problem === 'authority' ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
            {t('complaints.officeHint')}
          </p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${ids}-ref`} className="text-sm font-medium">{t('complaints.reference')}</label>
          <input
            className={field}
            id={`${ids}-ref`}
            value={reference}
            maxLength={40}
            inputMode="text"
            autoComplete="off"
            onChange={(e) => setReference(e.target.value)}
            aria-invalid={problem === 'reference'}
            aria-describedby={`${ids}-ref-hint`}
          />
          <p id={`${ids}-ref-hint`} className={cn('text-xs', problem === 'reference' ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
            {t('complaints.referenceHint')}
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor={`${ids}-date`} className="text-sm font-medium">{t('complaints.filedOn')}</label>
          <input
            className={field}
            id={`${ids}-date`}
            type="date"
            value={filedOn}
            max={today}
            onChange={(e) => setFiledOn(e.target.value)}
            aria-invalid={problem === 'date'}
          />
          {problem === 'date' && <p className="text-xs text-red-800 dark:text-red-300">{t('complaints.dateHint')}</p>}
        </div>
      </div>
      {save.isError && <Notice tone="error">{t(errorKey(save.error))}</Notice>}
      {save.isSuccess && <Notice tone="success">{t('complaints.saved')}</Notice>}
      <Button type="submit" disabled={save.isPending}>{save.isPending ? t('complaints.saving') : t('complaints.save')}</Button>
    </form>
  )
}

type Props = { issue: IssueDetail; place: IssuePlace | null; signedIn: boolean; url: string }

/**
 * "Take it to the authority": a ready message, the official channels for this place, and the public list of
 * complaints filed. Drushtikona never sends anything itself.
 */
export function ComplaintsSection({ issue, place, signedIn, url }: Props) {
  const { t } = useTranslation()
  const location = useLocation()
  const client = useQueryClient()
  const ui = currentLanguage()
  const open = issue.status !== 'RESOLVED'
  const channels = useQuery({ queryKey: ['filing-channels', issue.id], queryFn: () => fetchFilingChannels(issue.id), staleTime: 60 * 60_000 })
  const complaints = useQuery({ queryKey: ['complaints', issue.id], queryFn: () => fetchComplaints(issue.id) })

  // The message can be written in English, the area's language (Kannada in Karnataka) or the app's language.
  const choices = useMemo(() => {
    const codes = ['en', place?.local_lang, ui].filter((c): c is LanguageCode => languages.some((l) => l.code === c))
    return [...new Set(codes)]
  }, [place?.local_lang, ui])
  const [msgLang, setMsgLang] = useState<LanguageCode>('en')
  const bundle = useQuery({ queryKey: ['language-bundle', msgLang], queryFn: async () => (await ensureLanguage(msgLang), true), staleTime: Infinity })
  const [edited, setEdited] = useState<string | null>(null)
  const fixed = bundle.data ? i18n.getFixedT(msgLang) : null
  const generated = fixed ? complaintMessage(issue, place, url, fixed, msgLang) : ''
  const message = edited ?? generated
  const subject = fixed ? fixed('complaints.message.subject', { category: fixed(`category.${issue.category}`), title: issue.title }) : ''
  const copy = useMutation({ mutationFn: () => copyText(message) })
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['complaints', issue.id] })
    void client.invalidateQueries({ queryKey: ['timeline', issue.id] })
  }
  const list = complaints.data ?? []

  return (
    <section className="mt-8 space-y-4" aria-labelledby="complaints-title">
      <div>
        <h2 id="complaints-title" className="text-xl font-semibold">{t('complaints.title')}</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{open ? t('complaints.intro') : t('complaints.introResolved')}</p>
      </div>

      {list.length > 0 && (
        <div>
          <h3 className="font-medium">{t('complaints.filedTitle', { n: list.length })}</h3>
          <ul className="mt-2 space-y-2">
            {list.map((c) => (
              <ComplaintItem key={c.id} c={c} issueOpen={open} onChanged={refresh} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{t('complaints.trustNote')}</p>
        </div>
      )}
      {complaints.isError && <Notice tone="error">{t('complaints.loadError')}</Notice>}

      {open && (
        <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{t('complaints.step1')}</h3>
              {choices.length > 1 && (
                <div role="group" aria-label={t('complaints.messageLanguage')} className="inline-flex rounded-full border p-1">
                  {choices.map((code) => (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={msgLang === code}
                      onClick={() => {
                        setMsgLang(code)
                        setEdited(null)
                      }}
                      className={cn('rounded-full px-3 py-0.5 text-sm', msgLang === code ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary')}
                    >
                      {languages.find((l) => l.code === code)!.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <label htmlFor="complaint-text" className="sr-only">{t('complaints.messageLabel')}</label>
            <textarea
              id="complaint-text"
              lang={msgLang}
              className="min-h-56 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={message}
              onChange={(e) => setEdited(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" disabled={!message || copy.isPending} onClick={() => copy.mutate()}>
                <Copy aria-hidden className="size-4" />
                {t('complaints.copy')}
              </Button>
              <span role="status" className="text-sm text-muted-foreground">
                {copy.isSuccess && t('complaints.copied')}
              </span>
            </div>
            {copy.isError && <Notice tone="error">{t('share.copyFailed')}</Notice>}
            <p className="text-xs text-muted-foreground">{t('complaints.photoTip')}</p>
          </div>

          <div>
            <h3 className="font-semibold">{t('complaints.step2')}</h3>
            {channels.isPending && <p role="status" className="mt-2 text-sm">{t('common.loading')}</p>}
            {channels.isError && <div className="mt-2"><Notice tone="error">{t('complaints.loadError')}</Notice></div>}
            {channels.data?.length === 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                {t('complaints.noChannels')}{' '}
                <Link className="underline" to="/areas">{t('complaints.seeCoverage')}</Link>
              </p>
            )}
            {channels.data && channels.data.length > 0 && (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {channels.data.map((c) => (
                  <ChannelCard key={c.id} channel={c} message={message} subject={subject} issueId={issue.id} />
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="sr-only">{t('complaints.step3')}</h3>
            {signedIn ? (
              <RecordForm issueId={issue.id} channels={channels.data ?? []} onSaved={refresh} key={channels.data?.[0]?.id ?? 'none'} />
            ) : (
              <p className="text-sm">
                <Link className="underline" to="/login" state={{ from: location.pathname }}>{t('complaints.loginToRecord')}</Link>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
