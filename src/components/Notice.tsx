import type { ReactNode } from 'react'

export function Notice({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-md border p-3 text-sm ${
        tone === 'error'
          ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200'
          : 'border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/50 text-green-900 dark:text-green-200'
      }`}
    >
      {children}
    </div>
  )
}
