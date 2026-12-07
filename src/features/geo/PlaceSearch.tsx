import { useQuery } from '@tanstack/react-query'
import { useId, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { GeoSearchError, searchErrorKey, searchPlaces, type Place } from './geoapify'

const MIN_CHARS = 3

/** Accessible search box (ARIA combobox). Requests wait for a pause in typing and are cached. */
export function PlaceSearch({
  apiKey,
  onSelect,
  label,
  errorId,
}: {
  apiKey: string
  onSelect: (place: Place) => void
  /** Defaults to "Search for a locality". */
  label?: string
  /** Id of an error message shown by the form; marks the box invalid and links the message. */
  errorId?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const listId = `${id}-list`
  const [text, setText] = useState('')
  // What the resident typed. Choosing a result changes the box but must not trigger another search.
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const query = useDebouncedValue(term.trim(), 350)
  const enabled = query.length >= MIN_CHARS

  const search = useQuery({
    queryKey: ['places', query.toLowerCase()],
    queryFn: ({ signal }) => searchPlaces(query, { apiKey, signal }),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const places = enabled ? (search.data ?? []) : []
  const showList = open && places.length > 0

  function choose(place: Place) {
    setText(place.label)
    setOpen(false)
    setActive(-1)
    onSelect(place)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && places.length > 0) {
      event.preventDefault()
      setOpen(true)
      setActive((value) => (value + 1) % places.length)
    } else if (event.key === 'ArrowUp' && places.length > 0) {
      event.preventDefault()
      setActive((value) => (value <= 0 ? places.length - 1 : value - 1))
    } else if (event.key === 'Enter' && showList && places[active]) {
      event.preventDefault()
      choose(places[active])
    } else if (event.key === 'Escape' && showList) {
      event.preventDefault()
      setOpen(false)
      setActive(-1)
    }
  }

  let status = ''
  if (search.isError) {
    status = t(searchErrorKey[search.error instanceof GeoSearchError ? search.error.kind : 'response'])
  } else if (enabled && search.isFetching) status = t('geo.searching')
  else if (enabled && search.isSuccess) status = places.length > 0 ? t('geo.found', { count: places.length }) : t('geo.noneFound')

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-sm font-medium">
        {label ?? t('geo.searchLabel')}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
        value={text}
        placeholder={t('geo.placeholder')}
        onChange={(event) => {
          setText(event.target.value)
          setTerm(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t('geo.matching')}
        hidden={!showList}
        className="absolute z-[1000] mt-1 max-h-72 w-full overflow-auto rounded-md border bg-card shadow-md"
      >
        {places.map((place, index) => (
          <li
            key={place.id}
            id={`${id}-opt-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(place)}
            className={`cursor-pointer px-3 py-2 text-sm ${index === active ? 'bg-accent' : 'hover:bg-accent'}`}
          >
            {place.label}
          </li>
        ))}
      </ul>
      <p role="status" className="mt-1 min-h-5 text-sm text-muted-foreground">
        {status || (enabled ? '' : t('geo.minChars', { n: MIN_CHARS }))}
      </p>
    </div>
  )
}
