import { MapPin } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { homeLabel, type Place } from './geoapify'
import { PlaceSearch } from './PlaceSearch'

/** Picks a home locality from search results; once chosen, shows it with a button to choose again. */
export function HomePlacePicker({
  apiKey,
  value,
  onChange,
  errorId,
}: {
  apiKey: string
  value: Place | null
  onChange: (place: Place | null) => void
  errorId?: string
}) {
  const { t } = useTranslation()
  const labelId = useId()
  if (!value) return <PlaceSearch apiKey={apiKey} label={t('auth.homeLocality')} onSelect={onChange} errorId={errorId} />
  return (
    <div role="group" aria-labelledby={labelId}>
      <p id={labelId} className="block text-sm font-medium">{t('auth.homeLocality')}</p>
      <div className="mt-1 flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2">
        <MapPin aria-hidden className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate" title={value.label}>{homeLabel(value)}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          {t('auth.changePlace')}
        </Button>
      </div>
    </div>
  )
}
