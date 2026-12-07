import { Globe } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { isLanguageCode, languages } from './languages'
import { currentLanguage, setLanguage } from './index'
import { ThemeToggle } from "@/components/theme-toggle";

/** Names are written in their own language, so a resident can find theirs without reading English. */
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <Globe aria-hidden className="size-4 text-muted-foreground" />
      <label htmlFor={id} className="sr-only">
        {t('common.language')}
      </label>
      <select
        id={id}
        value={isLanguageCode(i18n.language) ? i18n.language : currentLanguage()}
        onChange={(event) => {
          if (isLanguageCode(event.target.value)) void setLanguage(event.target.value)
        }}
        className="rounded-md border border-input bg-background px-2 py-1 text-sm"
      >
        {languages.map((language) => (
          <option key={language.code} value={language.code} lang={language.code}>
            {language.name}
          </option>
        ))}
      </select>
    </div>
  )
}
