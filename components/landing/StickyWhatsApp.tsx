'use client'

import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Analytics } from '@/lib/analytics'
import { salesWhatsAppLink } from '@/lib/contacts'

/** The blocks that already offer WhatsApp themselves. */
const HAVE_THEIR_OWN = ['pricing', 'about', 'site-footer']

/**
 * Shown once the first screen (which has its own button) is scrolled away, and hidden while a
 * block with its own WhatsApp link is on screen.
 */
export function stickyIsShown(
  scrollY: number,
  viewport: number,
  blocks: ({ top: number; bottom: number } | null)[]
) {
  const another = blocks.some((block) => block && block.top < viewport && block.bottom > 0)
  return scrollY > viewport * 0.8 && !another
}

/** On a phone the way to write to us is always under the thumb. */
export function StickyWhatsApp() {
  const t = useTranslations('landing.specialists')
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const update = () => {
      const blocks = HAVE_THEIR_OWN.map(
        (id) => document.getElementById(id)?.getBoundingClientRect() ?? null
      )
      setShown(stickyIsShown(window.scrollY, window.innerHeight, blocks))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  if (!shown) return null

  return (
    // bottom left: the scroll-to-top button owns the right corner
    <a
      href={salesWhatsAppLink(t('firstMessage'))}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => Analytics.landingWhatsAppCta()}
      className="fixed left-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#1f7a5c] px-5 text-sm font-bold text-white shadow-xl shadow-black/20 md:hidden"
      style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      {t('whatsapp')}
    </a>
  )
}
