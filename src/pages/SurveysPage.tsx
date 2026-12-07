import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Star, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/context'
import { useRoles } from '@/features/auth/useRoles'
import { getProfile } from '@/features/profile/api'
import {
  answerSurvey,
  classifySurvey,
  closeSurvey,
  createSurvey,
  fetchResults,
  fetchSurveys,
  MIN_RESPONSES,
  surveyProblems,
  type NewQuestion,
} from '@/features/surveys/api'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { Survey, SurveyResult } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm'

function ErrorNotice({ error }: { error: unknown }) {
  const { t } = useTranslation()
  if (!error) return null
  return <Notice tone="error">{t(`surveys.errors.${classifySurvey(error)}`)}</Notice>
}

function AnswerForm({ survey, onDone }: { survey: Survey; onDone: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [values, setValues] = useState<Record<string, number>>({})
  const [missing, setMissing] = useState(false)
  const send = useMutation({ mutationFn: () => answerSurvey(survey.id, values), onSuccess: onDone })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (survey.questions.some((q) => values[q.id] === undefined)) return setMissing(true)
    setMissing(false)
    send.mutate()
  }
  return (
    <form onSubmit={submit} className="mt-4 space-y-5" noValidate>
      {survey.questions.map((q, qi) => (
        <fieldset key={q.id} className="space-y-2">
          <legend className="font-medium">{qi + 1}. {q.prompt}</legend>
          {q.kind === 'rating' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">{t('surveys.ratingLow')}</span>
              {[1, 2, 3, 4, 5].map((v) => (
                <label key={v} className={cn('flex size-10 cursor-pointer items-center justify-center rounded-full border text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', values[q.id] === v && 'border-primary bg-primary text-primary-foreground')}>
                  <input type="radio" className="sr-only" name={`${id}-${q.id}`} value={v} checked={values[q.id] === v} onChange={() => setValues({ ...values, [q.id]: v })} />
                  <span aria-hidden>{v}</span>
                  <span className="sr-only">{t('surveys.ratingValue', { n: v })}</span>
                </label>
              ))}
              <span className="text-xs text-muted-foreground">{t('surveys.ratingHigh')}</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {q.options.map((option, oi) => (
                <label key={option} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="radio" name={`${id}-${q.id}`} checked={values[q.id] === oi} onChange={() => setValues({ ...values, [q.id]: oi })} />
                  {option}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      ))}
      {missing && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{t('surveys.answerAll')}</p>}
      <ErrorNotice error={send.error} />
      <p className="text-xs text-muted-foreground">{t('surveys.privacy', { min: MIN_RESPONSES })}</p>
      <Button type="submit" disabled={send.isPending}>{send.isPending ? t('surveys.sending') : t('surveys.send')}</Button>
    </form>
  )
}

function ResultBars({ r }: { r: SurveyResult }) {
  const { t } = useTranslation()
  const total = r.counts.reduce((a, b) => a + b, 0) || 1
  const labels = r.kind === 'rating' ? ['1', '2', '3', '4', '5'] : r.options!
  return (
    <div className="space-y-2">
      <p className="font-medium">{r.ordinal}. {r.prompt}</p>
      {r.kind === 'rating' && r.average !== null && (
        <p className="inline-flex items-center gap-1 text-sm">
          <Star aria-hidden className="size-4 fill-amber-400 text-amber-500" />
          {t('surveys.average', { n: Number(r.average) })}
        </p>
      )}
      <ul className="space-y-1.5">
        {labels.map((label, i) => {
          const n = r.counts[i] ?? 0
          const pct = Math.round((100 * n) / total)
          return (
            <li key={label} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate">{r.kind === 'rating' ? t('surveys.ratingValue', { n: i + 1 }) : label}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
                <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </span>
              <span className="w-20 text-right tabular-nums text-muted-foreground">{t('surveys.countPct', { n, pct })}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Results({ survey }: { survey: Survey }) {
  const { t } = useTranslation()
  const enough = survey.response_count >= MIN_RESPONSES
  const results = useQuery({ queryKey: ['survey-results', survey.id, survey.response_count], queryFn: () => fetchResults(survey.id), enabled: enough })
  if (!enough) {
    return <p className="mt-4 rounded-xl border border-dashed p-4 text-sm">{t('surveys.tooFew', { n: survey.response_count, min: MIN_RESPONSES })}</p>
  }
  return (
    <div className="mt-4 space-y-5">
      {results.isPending && <p role="status">{t('common.loading')}</p>}
      {results.isError && <ErrorNotice error={results.error} />}
      {results.data?.map((r) => <ResultBars key={r.question_id} r={r} />)}
    </div>
  )
}

function SurveyCard({ survey, isModerator }: { survey: Survey; isModerator: boolean }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const lang = currentLanguage()
  const refresh = () => client.invalidateQueries({ queryKey: ['surveys'] })
  const close = useMutation({ mutationFn: () => closeSurvey(survey.id), onSuccess: refresh })
  const canAnswer = survey.is_open && survey.in_my_area && !survey.answered
  const showResults = survey.answered || !survey.is_open || isModerator
  return (
    <article className="rounded-2xl border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{survey.title}</h2>
          <p className="text-sm text-muted-foreground">
            {survey.is_open
              ? t('surveys.openUntil', { area: survey.area_label, date: formatDate(survey.closes_at, lang) })
              : t('surveys.closedOn', { area: survey.area_label, date: formatDate(survey.closes_at, lang) })}
          </p>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-xs font-medium', survey.is_open ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200' : 'bg-secondary')}>
          {survey.is_open ? t('surveys.open') : t('surveys.closed')}
        </span>
      </div>
      {survey.description && <p className="mt-2 max-w-[70ch] whitespace-pre-line">{survey.description}</p>}
      <p className="mt-2 text-sm text-muted-foreground">{t('surveys.responses', { n: survey.response_count })}</p>
      {survey.answered && <p className="mt-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">{t('surveys.thanks')}</p>}
      {canAnswer && <AnswerForm survey={survey} onDone={refresh} />}
      {!canAnswer && showResults && <Results survey={survey} />}
      {isModerator && survey.is_open && (
        <div className="mt-4 border-t pt-3">
          <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => close.mutate()}>{t('surveys.closeNow')}</Button>
          <ErrorNotice error={close.error} />
        </div>
      )}
    </article>
  )
}

const blankQuestion = (): NewQuestion => ({ prompt: '', kind: 'rating', options: ['', ''] })

function CreateSurvey({ home }: { home: { lat: number; lng: number; label: string | null } | null }) {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [areaLabel, setAreaLabel] = useState(home?.label ?? '')
  const [lat, setLat] = useState(home ? String(home.lat) : '')
  const [lng, setLng] = useState(home ? String(home.lng) : '')
  const [radius, setRadius] = useState(2000)
  const [days, setDays] = useState(14)
  const [questions, setQuestions] = useState<NewQuestion[]>([blankQuestion()])
  const [problems, setProblems] = useState<string[]>([])
  const [created, setCreated] = useState(false)
  const draft = { title, description, areaLabel, lat: Number(lat), lng: Number(lng), radius, days, questions }
  const create = useMutation({
    mutationFn: () => createSurvey(draft),
    onSuccess: () => {
      setOpen(false)
      setCreated(true)
      setTitle('')
      setDescription('')
      setQuestions([blankQuestion()])
      void client.invalidateQueries({ queryKey: ['surveys'] })
    },
  })
  const setQ = (i: number, q: Partial<NewQuestion>) => setQuestions(questions.map((x, j) => (j === i ? { ...x, ...q } : x)))
  const bad = (key: string) => problems.includes(key)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const found = surveyProblems(draft)
    const latN = Number(lat)
    const lngN = Number(lng)
    if (lat.trim() === '' || lng.trim() === '' || !Number.isFinite(latN) || !Number.isFinite(lngN) || Math.abs(latN) > 90 || Math.abs(lngN) > 180) found.push('centre')
    setProblems(found)
    if (found.length === 0) create.mutate()
  }

  if (!open) {
    return (
      <div className="space-y-2">
        {created && <Notice tone="success">{t('surveys.create.done')}</Notice>}
        <Button onClick={() => { setOpen(true); setCreated(false) }}>
          <Plus aria-hidden className="size-4" />
          {t('surveys.create.open')}
        </Button>
      </div>
    )
  }
  const err = (key: string, text: string) => bad(key) && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{text}</p>
  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border-2 border-dashed bg-card p-5" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-lg font-semibold">{t('surveys.create.title')}</h2>
      <div>
        <label htmlFor={`${id}-t`} className="text-sm font-medium">{t('surveys.create.surveyTitle')}</label>
        <input id={`${id}-t`} className={field} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={bad('title')} />
        {err('title', t('surveys.create.titleError'))}
      </div>
      <div>
        <label htmlFor={`${id}-d`} className="text-sm font-medium">{t('surveys.create.description')}</label>
        <textarea id={`${id}-d`} className={cn(field, 'min-h-16')} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('surveys.create.area')}</legend>
        <p className="text-xs text-muted-foreground">{t('surveys.create.areaHint')}</p>
        <label htmlFor={`${id}-a`} className="text-sm">{t('surveys.create.areaLabel')}</label>
        <input id={`${id}-a`} className={field} maxLength={100} value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} aria-invalid={bad('area')} />
        {err('area', t('surveys.create.areaError'))}
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor={`${id}-lat`} className="text-sm">{t('location.latitude')}</label>
            <input id={`${id}-lat`} className={field} inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} aria-invalid={bad('centre')} />
          </div>
          <div>
            <label htmlFor={`${id}-lng`} className="text-sm">{t('location.longitude')}</label>
            <input id={`${id}-lng`} className={field} inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} aria-invalid={bad('centre')} />
          </div>
          <div>
            <label htmlFor={`${id}-r`} className="text-sm">{t('surveys.create.radius')}</label>
            <select id={`${id}-r`} className={field} value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
              {[500, 1000, 2000, 5000, 10000, 20000].map((r) => <option key={r} value={r}>{t('neighbourhood.km', { n: r / 1000 })}</option>)}
            </select>
          </div>
        </div>
        {err('centre', t('surveys.create.centreError'))}
      </fieldset>
      <div>
        <label htmlFor={`${id}-days`} className="text-sm font-medium">{t('surveys.create.days')}</label>
        <select id={`${id}-days`} className={field} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[3, 7, 14, 30, 60].map((d) => <option key={d} value={d}>{t('surveys.create.daysValue', { n: d })}</option>)}
        </select>
      </div>

      <fieldset className="space-y-4">
        <legend className="text-sm font-medium">{t('surveys.create.questions')}</legend>
        {questions.map((q, i) => (
          <div key={i} className="space-y-2 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${id}-q${i}`} className="text-sm font-medium">{t('surveys.create.question', { n: i + 1 })}</label>
              {questions.length > 1 && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setQuestions(questions.filter((_, j) => j !== i))} aria-label={t('surveys.create.remove', { n: i + 1 })}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              )}
            </div>
            <input id={`${id}-q${i}`} className={field} maxLength={200} value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} aria-invalid={bad(`prompt-${i}`)} />
            {err(`prompt-${i}`, t('surveys.create.promptError'))}
            <div className="flex flex-wrap gap-4 text-sm" role="radiogroup" aria-label={t('surveys.create.kind', { n: i + 1 })}>
              {(['rating', 'choice'] as const).map((k) => (
                <label key={k} className="inline-flex items-center gap-2">
                  <input type="radio" name={`${id}-k${i}`} checked={q.kind === k} onChange={() => setQ(i, { kind: k })} />
                  {t(`surveys.create.kinds.${k}`)}
                </label>
              ))}
            </div>
            {q.kind === 'choice' && (
              <div className="space-y-2">
                {q.options.map((o, oi) => (
                  <input
                    key={oi}
                    className={field}
                    maxLength={60}
                    value={o}
                    aria-label={t('surveys.create.option', { q: i + 1, n: oi + 1 })}
                    onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === oi ? e.target.value : x)) })}
                  />
                ))}
                {q.options.length < 6 && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setQ(i, { options: [...q.options, ''] })}>{t('surveys.create.addOption')}</Button>
                )}
                {err(`options-${i}`, t('surveys.create.optionsError'))}
              </div>
            )}
          </div>
        ))}
        {questions.length < 5 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setQuestions([...questions, blankQuestion()])}>{t('surveys.create.addQuestion')}</Button>
        )}
      </fieldset>
      <ErrorNotice error={create.error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={create.isPending}>{t('surveys.create.publish')}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

export function SurveysPage() {
  const { t } = useTranslation()
  const userId = useAuth().session?.user.id ?? ''
  const { isModerator } = useRoles()
  const profile = useQuery({ queryKey: ['profile', userId], queryFn: () => getProfile(userId), enabled: userId !== '' })
  const surveys = useQuery({ queryKey: ['surveys'], queryFn: fetchSurveys })
  const hasHome = profile.data?.home_lat != null
  const home = profile.data && hasHome ? { lat: profile.data.home_lat!, lng: profile.data.home_lng!, label: profile.data.home_locality_text } : null
  const mine = surveys.data?.filter((s) => s.in_my_area) ?? []
  const others = surveys.data?.filter((s) => !s.in_my_area) ?? []

  return (
    <main id="main" className="m-rise mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('planned.surveys.title')}</h1>
      <p className="mt-2 max-w-[70ch] text-muted-foreground">{t('surveys.intro', { min: MIN_RESPONSES })}</p>
      {profile.data && !hasHome && (
        <p className="mt-4 rounded-xl border bg-card p-4 text-sm">
          {t('surveys.noHome')} <Link className="underline" to="/profile">{t('dashboard.addInProfile')}</Link>
        </p>
      )}
      {isModerator && profile.data && <div className="mt-6"><CreateSurvey home={home} /></div>}

      <div className="mt-6 space-y-4">
        {surveys.isPending && <p role="status">{t('common.loading')}</p>}
        {surveys.isError && <Notice tone="error">{t('surveys.loadError')}</Notice>}
        {surveys.data && mine.length === 0 && hasHome && (
          <p className="rounded-2xl border bg-card p-6 text-center text-muted-foreground">{t('surveys.empty')}</p>
        )}
        {mine.map((s) => <SurveyCard key={s.id} survey={s} isModerator={isModerator} />)}
        {isModerator && others.length > 0 && (
          <>
            <h2 className="pt-4 text-lg font-semibold">{t('surveys.otherAreas')}</h2>
            {others.map((s) => <SurveyCard key={s.id} survey={s} isModerator={isModerator} />)}
          </>
        )}
      </div>
    </main>
  )
}
