import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Route } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { useRoles } from '@/features/auth/useRoles'
import { cn } from '@/lib/utils'
import { fetchIssueRoad, setIssueRoad, validRoad } from './api'

/** The road an issue is on and what has happened along that stretch. Moderators can add or correct the road. */
export function IssueRoad({ issueId, signedIn }: { issueId: string; signedIn: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const { isModerator } = useRoles()
  const road = useQuery({ queryKey: ['issue-road', issueId], queryFn: () => fetchIssueRoad(issueId) })
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const save = useMutation({
    mutationFn: () => setIssueRoad(issueId, text.trim() || null),
    onSuccess: () => {
      setEditing(false)
      void client.invalidateQueries({ queryKey: ['issue-road', issueId] })
    },
  })
  const r = road.data
  const canEdit = signedIn && isModerator
  if (!r && !canEdit) return null
  const card = r?.ward_code ? `/wards/${encodeURIComponent(r.ward_code)}#roads` : r?.district_code ? `/districts/${encodeURIComponent(r.district_code)}#roads` : null

  return (
    <div className="space-y-1 text-sm">
      {r && (
        <>
          <p className="inline-flex items-center gap-1.5 font-medium">
            <Route aria-hidden className="size-4" />
            {t('roads.on', { road: r.road_name })}
          </p>
          {r.reports > 1 ? (
            <p className="text-muted-foreground">
              {t('roads.stretch', { n: r.reports, m: r.span_m, open: r.open_now, fixed: r.fixed })}{' '}
              {r.repairs_failed > 0 && (
                <span className="font-medium text-red-800 dark:text-red-300">{t('roads.failed', { n: r.repairs_failed })}</span>
              )}
            </p>
          ) : (
            <p className="text-muted-foreground">{t('roads.alone')}</p>
          )}
          {card && r.reports > 1 && (
            <Link className="underline" to={card}>{t('roads.seeAll')}</Link>
          )}
        </>
      )}
      {canEdit && !editing && (
        <button
          type="button"
          className="block text-muted-foreground underline"
          onClick={() => {
            setText(r?.road_name ?? '')
            setEditing(true)
          }}
        >
          {r ? t('roads.correct') : t('roads.add')}
        </button>
      )}
      {canEdit && editing && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim() !== '' && !validRoad(text)) return setBad(true)
            setBad(false)
            save.mutate()
          }}
        >
          <div>
            <label htmlFor={`${id}-road`} className="block text-xs font-medium">{t('roads.nameLabel')}</label>
            <input
              id={`${id}-road`}
              className="h-8 rounded-md border border-input bg-background px-2"
              value={text}
              maxLength={120}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={bad}
              aria-describedby={`${id}-hint`}
            />
          </div>
          <Button size="sm" type="submit" disabled={save.isPending}>{t('roads.save')}</Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
          <p id={`${id}-hint`} className={cn('w-full text-xs', bad ? 'text-red-800 dark:text-red-300' : 'text-muted-foreground')}>{t('roads.nameHint')}</p>
          {save.isError && <div className="w-full"><Notice tone="error">{t('roads.saveError')}</Notice></div>}
        </form>
      )}
    </div>
  )
}
