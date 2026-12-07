import { useMutation } from '@tanstack/react-query'
import { ImageDown, Link2, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/utils'
import { drawShareCard, type CardSpec } from './card'
import { copyText, fileSlug, shareImage, whatsappUrl } from './share'

type Props = {
  /** The message sent with the link (WhatsApp) or the image. Ends with the page address. */
  text: string
  url: string
  /** Built only when someone asks for the image. */
  card: () => CardSpec
  title: string
  className?: string
}

/** WhatsApp first: it is how most neighbourhood news travels in India. */
export function ShareBar({ text, url, card, title, className }: Props) {
  const { t } = useTranslation()
  const [done, setDone] = useState<'' | 'copied' | 'downloaded' | 'shared'>('')
  const copy = useMutation({ mutationFn: () => copyText(url), onSuccess: () => setDone('copied') })
  const image = useMutation({
    mutationFn: async () => shareImage(await drawShareCard(card()), `${fileSlug(title)}.png`, text),
    onSuccess: (result) => setDone(result === 'cancelled' ? '' : result),
  })

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('share.label')}>
        <a
          className={cn(buttonVariants({ variant: 'default' }), 'bg-[#1f7a4d] text-white hover:bg-[#1a6a43]')}
          href={whatsappUrl(text)}
          target="_blank"
          rel="noreferrer noopener"
        >
          <MessageCircle aria-hidden className="size-4" />
          {t('share.whatsapp')}
        </a>
        <Button variant="outline" disabled={image.isPending} onClick={() => image.mutate()}>
          <ImageDown aria-hidden className="size-4" />
          {image.isPending ? t('share.making') : t('share.image')}
        </Button>
        <Button variant="outline" disabled={copy.isPending} onClick={() => copy.mutate()}>
          <Link2 aria-hidden className="size-4" />
          {t('share.copyLink')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {done === 'copied' && t('share.copied')}
        {done === 'downloaded' && t('share.downloaded')}
        {done === 'shared' && t('share.shared')}
      </p>
      {(copy.isError || image.isError) && <Notice tone="error">{t(copy.isError ? 'share.copyFailed' : 'share.imageFailed')}</Notice>}
    </div>
  )
}
