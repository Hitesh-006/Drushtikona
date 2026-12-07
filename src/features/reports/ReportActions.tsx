import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { categories } from '@/features/issues/categories'
import type { IssueCategory, MyIssue } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { EditError, editMyReport, withdrawMyReport } from './api'

const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm'

/** Edit or withdraw a report that is still pending, or correct a rejected one and send it again. */
export function ReportActions({ report }: { report: MyIssue }) {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const [mode, setMode] = useState<'none' | 'edit' | 'withdraw'>('none')
  const [category, setCategory] = useState<IssueCategory>(report.category)
  const [title, setTitle] = useState(report.title)
  const [description, setDescription] = useState(report.description ?? '')
  const [severity, setSeverity] = useState(report.severity === null ? '' : String(report.severity))
  const [invalid, setInvalid] = useState(false)
  const done = () => {
    setMode('none')
    void client.invalidateQueries({ queryKey: ['my-issues'] })
  }
  const save = useMutation({
    mutationFn: () => editMyReport(report.id, { category, title, description, severity: severity ? Number(severity) : null }),
    onSuccess: done,
  })
  const withdraw = useMutation({ mutationFn: () => withdrawMyReport(report.id), onSuccess: done })
  const rejected = report.status === 'REJECTED'
  if (report.status !== 'PENDING_REVIEW' && !rejected) return null
  if (rejected && report.duplicate_of) return null
  const error = save.error ?? withdraw.error
  const errorKind = error instanceof EditError ? error.kind : error ? 'unknown' : null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const n = title.trim().length
    if (n < 5 || n > 120 || description.trim().length > 2000) return setInvalid(true)
    setInvalid(false)
    save.mutate()
  }

  return (
    <div className="mt-3 border-t pt-3">
      {mode === 'none' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setMode('edit')}>
            <Pencil aria-hidden className="size-4" />
            {rejected ? t('myReports.actions.correct') : t('myReports.actions.edit')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMode('withdraw')}>
            <Trash2 aria-hidden className="size-4" />
            {t('myReports.actions.withdraw')}
          </Button>
        </div>
      )}
      {mode === 'withdraw' && (
        <div className="space-y-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-950 dark:text-red-100">
          <p>{t('myReports.actions.withdrawConfirm')}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
              {t('myReports.actions.withdrawYes')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode('none')}>{t('common.cancel')}</Button>
          </div>
        </div>
      )}
      {mode === 'edit' && (
        <form onSubmit={submit} noValidate className="space-y-3" aria-label={t('myReports.actions.formLabel', { title: report.title })}>
          {rejected && <p className="text-sm">{t('myReports.actions.correctHint')}</p>}
          <div>
            <label htmlFor={`${id}-c`} className="text-sm font-medium">{t('report.categoryLabel')}</label>
            <select id={`${id}-c`} className={field} value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
              {categories.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-t`} className="text-sm font-medium">{t('report.titleLabel')}</label>
            <input id={`${id}-t`} className={field} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={invalid} />
          </div>
          <div>
            <label htmlFor={`${id}-d`} className="text-sm font-medium">{t('report.detailsLabel')}</label>
            <textarea id={`${id}-d`} className={cn(field, 'min-h-20')} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${id}-s`} className="text-sm font-medium">{t('report.severityLabel')}</label>
            <select id={`${id}-s`} className={field} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="">{t('report.notSure')}</option>
              {(['minor', 'inconvenient', 'soon', 'risk', 'dangerous'] as const).map((k, i) => (
                <option key={k} value={i + 1}>{t(`severity.${k}`)}</option>
              ))}
            </select>
          </div>
          {invalid && <p role="alert" className="text-sm text-red-800 dark:text-red-300">{t('myReports.actions.invalid')}</p>}
          {errorKind && <Notice tone="error">{t(`myReports.actions.errors.${errorKind}`)}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" type="submit" disabled={save.isPending}>
              {rejected ? t('myReports.actions.resend') : t('myReports.actions.save')}
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode('none')}>{t('common.cancel')}</Button>
          </div>
        </form>
      )}
      {mode !== 'edit' && errorKind && <div className="mt-2"><Notice tone="error">{t(`myReports.actions.errors.${errorKind}`)}</Notice></div>}
    </div>
  )
}
