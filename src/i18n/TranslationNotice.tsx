import { useTranslation } from 'react-i18next'
import { languages } from './languages'

/** Honest about quality: shown until a native speaker has checked a language. */
export function TranslationNotice() {
  const { t, i18n } = useTranslation()
  const language = languages.find((l) => l.code === i18n.language)
  if (!language || language.reviewed) return null
  return (
    <p role="note" className="border-b bg-amber-50 dark:bg-amber-950/50 px-4 py-2 text-center text-sm text-amber-950 dark:text-amber-100">
      {t('layout.unreviewed')}
    </p>
  )
}
