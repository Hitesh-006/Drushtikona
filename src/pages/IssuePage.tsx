import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Flag, Landmark, ThumbsUp, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { useAuth } from '@/features/auth/context'
import {
  addComment,
  CommunityError,
  deleteComment,
  fetchComments,
  fetchIssue,
  flagComment,
  toggleSupport,
} from '@/features/community/api'
import { fetchComplaints, fetchIssuePlace } from '@/features/complaints/api'
import { ComplaintsSection } from '@/features/complaints/ComplaintsSection'
import { placeText } from '@/features/complaints/message'
import { CategoryDisc, StatusChip } from '@/features/issues/IssueBadges'
import { signedPhotoUrls } from '@/features/reports/api'
import { daysBetween } from '@/features/resolution/api'
import { ProgressSection } from '@/features/resolution/ProgressSection'
import { IssueRoad } from '@/features/roads/IssueRoad'
import type { CardTone } from '@/features/share/card'
import { ShareBar } from '@/features/share/ShareBar'
import { currentLanguage } from '@/i18n'
import { formatDate } from '@/i18n/format'
import type { FlagReason, IssueComment, IssueStatus } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const statusTone: Record<IssueStatus, CardTone> = {
  PENDING_REVIEW: 'neutral',
  REJECTED: 'neutral',
  APPROVED: 'warn',
  RECURRING: 'bad',
  IN_PROGRESS: 'neutral',
  RESOLUTION_PENDING_VERIFICATION: 'neutral',
  RESOLVED: 'good',
}

const flagReasons: FlagReason[] = ['abusive', 'personal_info', 'spam', 'off_topic']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function errorKey(error: unknown) {
  return `issue.errors.${error instanceof CommunityError ? error.kind : 'unknown'}`
}

function CommentItem({ comment, signedIn, onChanged }: { comment: IssueComment; signedIn: boolean; onChanged: () => void }) {
  const { t } = useTranslation()
  const [flagging, setFlagging] = useState(false)
  const [flagged, setFlagged] = useState(false)
  const remove = useMutation({ mutationFn: () => deleteComment(comment.id), onSuccess: onChanged })
  const flag = useMutation({
    mutationFn: (reason: FlagReason) => flagComment(comment.id, reason),
    onSuccess: () => {
      setFlagging(false)
      setFlagged(true)
    },
  })

  return (
    <li className="rounded-xl border bg-card p-3">
      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="font-semibold">{comment.author_name || t('moderation.deletedAccount')}</span>
        {comment.is_reporter && (
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{t('issue.reporterBadge')}</span>
        )}
        <span className="text-muted-foreground">{formatDate(comment.created_at, currentLanguage())}</span>
      </p>
      <p className="mt-1 whitespace-pre-line break-words">{comment.body}</p>
      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        {comment.is_mine && (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted-foreground underline"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            <Trash2 aria-hidden className="size-3.5" />
            {t('issue.deleteComment')}
          </button>
        )}
        {signedIn && !comment.is_mine && !flagged && (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted-foreground underline"
            aria-expanded={flagging}
            onClick={() => setFlagging((v) => !v)}
          >
            <Flag aria-hidden className="size-3.5" />
            {t('issue.flag')}
          </button>
        )}
        {flagged && <span role="status" className="text-muted-foreground">{t('issue.flagged')}</span>}
      </div>
      {flagging && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('issue.flagWhy')}>
          {flagReasons.map((reason) => (
            <button
              key={reason}
              type="button"
              className="rounded-full border px-3 py-1 text-sm hover:bg-accent"
              disabled={flag.isPending}
              onClick={() => flag.mutate(reason)}
            >
              {t(`issue.flagReasons.${reason}`)}
            </button>
          ))}
        </div>
      )}
      {(remove.isError || flag.isError) && (
        <div className="mt-2">
          <Notice tone="error">{t(errorKey(remove.error ?? flag.error))}</Notice>
        </div>
      )}
    </li>
  )
}

export function IssuePage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const location = useLocation()
  const { session } = useAuth()
  const signedIn = Boolean(session)
  const client = useQueryClient()
  const valid = uuid.test(id)

  const issue = useQuery({ queryKey: ['issue', id, session?.user.id], queryFn: () => fetchIssue(id), enabled: valid })
  const comments = useQuery({ queryKey: ['comments', id, session?.user.id], queryFn: () => fetchComments(id), enabled: valid && Boolean(issue.data) })
  const paths = issue.data?.image_paths ?? []
  const photos = useQuery({ queryKey: ['issue-photos', paths], queryFn: () => signedPhotoUrls(paths), enabled: paths.length > 0, staleTime: 5 * 60_000 })

  const place = useQuery({ queryKey: ['issue-place', id], queryFn: () => fetchIssuePlace(id), enabled: valid && Boolean(issue.data), staleTime: Infinity })
  // Shared with the complaints section (same query key), so this costs no extra request.
  const complaints = useQuery({ queryKey: ['complaints', id], queryFn: () => fetchComplaints(id), enabled: valid && Boolean(issue.data) })
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['issue', id] })
    void client.invalidateQueries({ queryKey: ['comments', id] })
  }
  const support = useMutation({ mutationFn: () => toggleSupport(id), onSuccess: refresh })
  const [body, setBody] = useState('')
  const [bodyError, setBodyError] = useState(false)
  const post = useMutation({
    mutationFn: () => addComment(id, body),
    onSuccess: () => {
      setBody('')
      refresh()
    },
  })

  if (!valid || issue.data === null) {
    return (
      <main id="main" className="m-fade mx-auto max-w-xl px-4 py-16">
        <h1 className="text-2xl font-semibold">{t('issue.notFoundTitle')}</h1>
        <p className="mt-2">{t('issue.notFound')}</p>
        <Link className="mt-4 inline-block underline" to="/explore">{t('dashboard.exploreMap')}</Link>
      </main>
    )
  }
  if (issue.isPending) return <p className="p-8" role="status">{t('common.loading')}</p>
  if (issue.isError) {
    return (
      <main id="main" className="mx-auto max-w-xl space-y-3 px-4 py-16">
        <Notice tone="error">{t('issue.loadError')}</Notice>
        <Button variant="outline" onClick={() => issue.refetch()}>{t('common.tryAgain')}</Button>
      </main>
    )
  }

  const data = issue.data
  const lang = currentLanguage()
  const where = place.data ? placeText(place.data, t, lang) : null
  const pageUrl = `${window.location.origin}/issues/${data.id}`
  const days = daysBetween(data.created_at)
  const open = data.status !== 'RESOLVED'
  const filed = complaints.data?.length ?? 0
  const shareText = [
    t('share.issue.headline', { title: data.title, category: t(`category.${data.category}`) }),
    where ? t('share.issue.where', { place: where }) : null,
    open ? t('share.issue.open', { n: days, supporters: data.support_count }) : t('share.issue.fixed'),
    t('share.issue.see', { url: pageUrl }),
  ]
    .filter(Boolean)
    .join('\n')
  const card = () => ({
    photoUrl: paths[0] ? photos.data?.[paths[0]] : null,
    eyebrow: [t(`category.${data.category}`), where].filter(Boolean).join(' · '),
    title: data.title,
    status: { text: t(`status.${data.status}`), tone: data.status === 'APPROVED' && days > 30 ? ('bad' as const) : statusTone[data.status] },
    stats: [
      { value: String(days), label: open ? t('share.card.daysOpen') : t('share.card.daysSinceReport') },
      { value: String(data.support_count), label: t('share.card.supporters') },
      { value: String(filed), label: t('share.card.complaints') },
    ],
    footer: pageUrl.replace(/^https?:\/\//, ''),
  })
  const reportCard = place.data?.ward_code
    ? { to: `/wards/${encodeURIComponent(place.data.ward_code)}`, label: t('cards.cardFor', { place: where }) }
    : place.data?.district_code
      ? { to: `/districts/${encodeURIComponent(place.data.district_code)}`, label: t('cards.cardFor', { place: where }) }
      : null
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const length = body.trim().length
    if (length < 2 || length > 1000) {
      setBodyError(true)
      return
    }
    setBodyError(false)
    post.mutate()
  }

  return (
    <main id="main" className="m-fade mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        {paths.length > 0 && (
          <ul className="flex gap-1 overflow-x-auto bg-secondary">
            {paths.map((path, i) => (
              <li key={path} className="shrink-0">
                {photos.data?.[path] ? (
                  <img src={photos.data[path]} alt={t('myReports.photoAlt', { n: i + 1, title: data.title })} className="h-56 w-auto max-w-[24rem] object-cover" />
                ) : (
                  <span className="flex h-56 w-56 items-center justify-center text-sm text-muted-foreground">
                    {photos.isError ? t('myReports.photoMissing') : t('myReports.photoLoading')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-3 p-5">
          <div className="flex items-start gap-3">
            <CategoryDisc category={data.category} severity={data.severity} size={48} />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl leading-tight font-bold tracking-tight">{data.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('myReports.meta', {
                  category: t(`category.${data.category}`),
                  severity: data.severity === null ? t('severity.notRated') : t('severity.label', { n: data.severity }),
                  date: formatDate(data.created_at, currentLanguage()),
                })}
              </p>
            </div>
            <StatusChip status={data.status} className="shrink-0" />
          </div>
          {data.description && <p className="whitespace-pre-line">{data.description}</p>}
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span>{t('myReports.pin', { latitude: data.lat.toFixed(5), longitude: data.lng.toFixed(5) })}</span>
            <a
              className="inline-flex items-center gap-1 underline"
              href={`https://www.openstreetmap.org/?mlat=${data.lat}&mlon=${data.lng}#map=18/${data.lat}/${data.lng}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              {t('moderation.openMap')}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          </p>
          <IssueRoad issueId={data.id} signedIn={signedIn} />
          {reportCard && (
            <p className="text-sm">
              <Link className="inline-flex items-center gap-1 underline" to={reportCard.to}>
                <Landmark aria-hidden className="size-3.5" />
                {reportCard.label}
              </Link>
            </p>
          )}
          <p className="text-xs text-muted-foreground">{t('explore.approvedNote')}</p>

          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            {signedIn && !data.is_mine && (
              <Button
                variant={data.supported_by_me ? 'default' : 'outline'}
                aria-pressed={data.supported_by_me}
                disabled={support.isPending}
                onClick={() => support.mutate()}
              >
                <ThumbsUp aria-hidden className="size-4" />
                {data.supported_by_me ? t('issue.supported') : t('issue.support')}
              </Button>
            )}
            <p className="text-sm" aria-live="polite">
              {data.support_count === 1 ? t('issue.supportCountOne') : t('issue.supportCount', { n: data.support_count })}
            </p>
            {!signedIn && (
              <Link className={cn(buttonVariants({ variant: 'outline' }))} to="/login" state={{ from: location.pathname }}>
                {t('issue.loginToJoin')}
              </Link>
            )}
            {data.is_mine && <p className="text-sm text-muted-foreground">{t('issue.yourReport')}</p>}
          </div>
          {support.isError && <Notice tone="error">{t(errorKey(support.error))}</Notice>}
          <div className="border-t pt-4">
            <h2 className="mb-2 text-sm font-semibold">{t('share.issueTitle')}</h2>
            <ShareBar text={shareText} url={pageUrl} card={card} title={data.title} />
          </div>
        </div>
      </article>

      <ComplaintsSection issue={data} place={place.data ?? null} signedIn={signedIn} url={pageUrl} />

      <ProgressSection issue={data} signedIn={signedIn} onChanged={refresh} />

      <section className="mt-8" aria-labelledby="comments-title">
        <h2 id="comments-title" className="text-xl font-semibold">
          {t('issue.commentsTitle', { n: data.comment_count })}
        </h2>
        {comments.isPending && <p className="mt-3" role="status">{t('common.loading')}</p>}
        {comments.isError && <div className="mt-3"><Notice tone="error">{t('issue.commentsError')}</Notice></div>}
        {comments.data?.length === 0 && <p className="mt-3 text-muted-foreground">{t('issue.noComments')}</p>}
        {comments.data && comments.data.length > 0 && (
          <ul className="m-slide mt-3 space-y-2">
            {comments.data.map((c) => (
              <CommentItem key={c.id} comment={c} signedIn={signedIn} onChanged={refresh} />
            ))}
          </ul>
        )}

        {signedIn ? (
          <form className="mt-5 space-y-2" onSubmit={submit} noValidate>
            <label htmlFor="comment" className="text-sm font-medium">{t('issue.commentLabel')}</label>
            <textarea
              id="comment"
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2"
              maxLength={1000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={bodyError}
              aria-describedby="comment-hint"
            />
            <p id="comment-hint" className={cn('text-xs', bodyError ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>
              {bodyError ? t('issue.commentLength') : t('issue.commentHint')}
            </p>
            {post.isError && <Notice tone="error">{t(errorKey(post.error))}</Notice>}
            <Button type="submit" disabled={post.isPending}>
              {post.isPending ? t('issue.posting') : t('issue.post')}
            </Button>
          </form>
        ) : (
          <p className="mt-5 text-sm">
            <Link className="underline" to="/login" state={{ from: location.pathname }}>{t('issue.loginToComment')}</Link>
          </p>
        )}
      </section>
    </main>
  )
}
