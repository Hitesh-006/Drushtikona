import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { reverseLookup, type Place } from '@/features/geo/geoapify'
import { validRoad } from '@/features/roads/api'
import { categories } from '@/features/issues/categories'
import { submitReport, ReportError } from '@/features/reports/api'
import { LocationPicker } from '@/features/reports/LocationPicker'
import { PhotoPicker, type Photo } from '@/features/reports/PhotoPicker'
import { reportSchema } from '@/features/reports/schemas'
import { env } from '@/lib/supabase'

const fieldClass =
  'mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive'

export function ReportPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const geoKey = env.ok ? env.geoapifyKey : null
  const form = useRef<HTMLFormElement>(null)
  // "Report it again" on a resolved issue opens this page at the same spot and category.
  const again = (useLocation().state as { again?: { lat: number; lng: number; category: string } } | null)?.again
  const [photos, setPhotos] = useState<Photo[]>([])
  const [lat, setLat] = useState(again ? String(again.lat) : '')
  const [lng, setLng] = useState(again ? String(again.lng) : '')
  const [placeLabel, setPlaceLabel] = useState('')
  const [road, setRoad] = useState('')
  const [roadFromMap, setRoadFromMap] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [sentTitle, setSentTitle] = useState<string | null>(null)

  const send = useMutation({
    mutationFn: (values: ReturnType<typeof reportSchema.parse>) => submitReport(values, photos, road.trim() || null),
    onSuccess: (_id, values) => {
      void queryClient.invalidateQueries({ queryKey: ['my-issues'] })
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      setPhotos([])
      setLat('')
      setLng('')
      setPlaceLabel('')
      setRoad('')
      setRoadFromMap(false)
      setSentTitle(values.title)
      form.current?.reset()
    },
  })

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = reportSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    const found: Record<string, string> = {}
    for (const issue of result.error?.issues ?? []) found[String(issue.path[0])] ??= issue.message
    if (road.trim() !== '' && !validRoad(road)) found.road = 'report.roadInvalid'
    setErrors(found)
    setSentTitle(null)
    if (result.success && !found.road) send.mutate(result.data)
  }

  function onPlace(place: Place) {
    setPlaceLabel((current) => (current.trim() === '' ? place.label.slice(0, 200) : current))
  }

  // When the pin moves, suggest the nearest address as the landmark, unless the resident typed their own.
  const suggested = useRef<string | null>(null)
  const labelNow = useRef(placeLabel)
  useEffect(() => {
    labelNow.current = placeLabel
  }, [placeLabel])
  const [autoFilled, setAutoFilled] = useState(false)
  // The road comes from the same lookup; a road the resident typed is never replaced.
  const suggestedRoad = useRef<string | null>(null)
  const roadNow = useRef(road)
  useEffect(() => {
    roadNow.current = road
  }, [road])
  useEffect(() => {
    const a = Number(lat)
    const b = Number(lng)
    if (!geoKey || lat.trim() === '' || lng.trim() === '' || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const { label: text, street } = await reverseLookup(a, b, { apiKey: geoKey, signal: controller.signal })
      if (controller.signal.aborted) return
      const typedRoad = roadNow.current
      if (typedRoad.trim() === '' || typedRoad === suggestedRoad.current) {
        suggestedRoad.current = street ?? ''
        setRoad(street ?? '')
        setRoadFromMap(Boolean(street))
      }
      if (!text) return
      const current = labelNow.current
      if (current.trim() !== '' && current !== suggested.current) return
      suggested.current = text
      setPlaceLabel(text)
      setAutoFilled(true)
    }, 700)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [lat, lng, geoKey])

  const failure = send.error instanceof ReportError ? send.error.kind : send.isError ? 'unknown' : null

  return (
    <main id="main" className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{t('report.title')}</h1>
      <p className="mt-2 text-muted-foreground">
        {t('report.intro')}
      </p>

      {sentTitle !== null && (
        <div className="mt-4 space-y-3">
          <Notice tone="success">
            {t('report.sent', { title: sentTitle })}
          </Notice>
          <Link className={buttonVariants({ variant: 'outline' })} to="/my-reports">
            {t('report.viewMine')}
          </Link>
        </div>
      )}

      <form ref={form} className="m-rise mt-6 space-y-6" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="category" className="block text-sm font-medium">
            {t('report.categoryLabel')}
          </label>
          <select
            id="category"
            name="category"
            defaultValue={again && (categories as readonly string[]).includes(again.category) ? again.category : ''}
            aria-invalid={errors.category ? true : undefined}
            aria-describedby={errors.category ? 'category-error' : undefined}
            className={fieldClass}
          >
            <option value="" disabled>
              {t('report.categoryPlaceholder')}
            </option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(`category.${c}`)}
              </option>
            ))}
          </select>
          {errors.category && (
            <p id="category-error" className="mt-1 text-sm text-destructive">
              {t(errors.category)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="title" className="block text-sm font-medium">
            {t('report.titleLabel')}
          </label>
          <input
            id="title"
            name="title"
            maxLength={200}
            autoComplete="off"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? 'title-error' : undefined}
            className={fieldClass}
          />
          {errors.title && (
            <p id="title-error" className="mt-1 text-sm text-destructive">
              {t(errors.title)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium">
            {t('report.detailsLabel')}
          </label>
          <textarea
            id="description"
            name="description"
            rows={4}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? 'description-error' : undefined}
            className={fieldClass}
          />
          {errors.description && (
            <p id="description-error" className="mt-1 text-sm text-destructive">
              {t(errors.description)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="severity" className="block text-sm font-medium">
            {t('report.severityLabel')}
          </label>
          <select id="severity" name="severity" defaultValue="" className={fieldClass}>
            <option value="">{t('report.notSure')}</option>
            <option value="1">{t('severity.minor')}</option>
            <option value="2">{t('severity.inconvenient')}</option>
            <option value="3">{t('severity.soon')}</option>
            <option value="4">{t('severity.risk')}</option>
            <option value="5">{t('severity.dangerous')}</option>
          </select>
          <p className="mt-1 text-sm text-muted-foreground">{t('report.severityHint')}</p>
        </div>

        <LocationPicker
          apiKey={geoKey}
          lat={lat}
          lng={lng}
          errors={{ lat: errors.lat, lng: errors.lng }}
          onChange={(a, b) => {
            setLat(a)
            setLng(b)
          }}
          onPlace={onPlace}
        />

        <div>
          <label htmlFor="placeLabel" className="block text-sm font-medium">
            {t('report.landmarkLabel')}
          </label>
          <input
            id="placeLabel"
            name="placeLabel"
            value={placeLabel}
            onChange={(event) => {
              setPlaceLabel(event.target.value)
              setAutoFilled(false)
            }}
            maxLength={250}
            autoComplete="off"
            aria-invalid={errors.placeLabel ? true : undefined}
            aria-describedby={errors.placeLabel ? 'placeLabel-error' : 'placeLabel-hint'}
            className={fieldClass}
          />
          <p id="placeLabel-hint" className="mt-1 text-sm text-muted-foreground">
            {autoFilled ? t('report.landmarkSuggested') : t('report.landmarkHint')}
          </p>
          {errors.placeLabel && (
            <p id="placeLabel-error" className="mt-1 text-sm text-destructive">
              {t(errors.placeLabel)}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="road" className="block text-sm font-medium">
            {t('report.roadLabel')}
          </label>
          <input
            id="road"
            value={road}
            onChange={(event) => {
              setRoad(event.target.value)
              setRoadFromMap(false)
            }}
            maxLength={120}
            autoComplete="off"
            aria-invalid={errors.road ? true : undefined}
            aria-describedby={errors.road ? 'road-error' : 'road-hint'}
            className={fieldClass}
          />
          <p id="road-hint" className="mt-1 text-sm text-muted-foreground">
            {roadFromMap ? t('report.roadSuggested') : t('report.roadHint')}
          </p>
          {errors.road && (
            <p id="road-error" className="mt-1 text-sm text-destructive">
              {t(errors.road)}
            </p>
          )}
        </div>

        <PhotoPicker photos={photos} onChange={setPhotos} />

        {failure && <Notice tone="error">{t(`report.errors.${failure}`)}</Notice>}
        {Object.keys(errors).length > 0 && (
          <Notice tone="error">{t('report.fixFields')}</Notice>
        )}
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? t('report.sending') : t('report.send')}
        </Button>
      </form>
    </main>
  )
}
