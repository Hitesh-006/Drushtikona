import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <main id="main" className="m-fade mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-semibold">{t('layout.notFound')}</h1>
      <Link className="mt-4 inline-block text-green-800 dark:text-green-300 underline" to="/">
        {t('common.backHome')}
      </Link>
    </main>
  )
}
