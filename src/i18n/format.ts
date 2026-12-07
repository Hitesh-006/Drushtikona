import type { LanguageCode } from './languages'

/** Latin digits in every language, so numbers match the map and the database. */
const locale = (code: LanguageCode) => `${code}-IN-u-nu-latn`

export const formatDate = (iso: string, code: LanguageCode) =>
  new Date(iso).toLocaleDateString(locale(code), { day: 'numeric', month: 'short', year: 'numeric' })

export const formatDateTime = (iso: string, code: LanguageCode) =>
  new Date(iso).toLocaleString(locale(code), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
