'use client'

import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Analytics } from '@/lib/analytics'
import { salesWhatsAppLink } from '@/lib/contacts'

/**
 * Shown once the first screen (which has its own button) is scrolled away, and hidden again
 * from the closing block on, so there are never two WhatsApp buttons in sight.
 */
export function stickyIsShown(scrollY: number, viewport: number, closingTop: number | null) {
  return scrollY > viewport * 0.8 && (closingTop === null || closingTop > viewport)
}

/** On a phone the way to write to us is always under the thumb. */
export function StickyWhatsApp() {
  const t = useTranslations('landing.specialists')
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const update = () => {
      const closing = document.getElementById('pricing')
      const top = closing ? closing.getBoundingClientRect().top : null
      setShown(stickyIsShown(window.scrollY, window.innerHeight, top))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  if (!shown) return null

  return (
    // bottom left: the footer's scroll-to-top button owns the right corner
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
