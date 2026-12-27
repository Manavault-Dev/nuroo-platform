'use client'

import { ArrowUp } from 'lucide-react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Link } from '@/i18n/navigation'
import { Analytics } from '@/lib/analytics'
import { SALES_EMAIL, SALES_PHONE_LABEL, salesWhatsAppLink } from '@/lib/contacts'
import { StoreLinks } from './parents/StoreLinks'

const LINK = 'text-sm text-white/90 transition-colors hover:text-white'

/**
 * The last dark card of the design with the footer inside it. A centre is asked to open a cabinet;
 * a parent is offered the app.
 */
export function Closing({ parents = false }: { parents?: boolean }) {
  const t = useTranslations('landing.design.closing')
  const family = useTranslations('landing.design.family.closing')
  const first = useTranslations('landing.specialists')
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 300)
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  const columns = [
    {
      title: t('product'),
      links: parents
        ? [
            { href: '/marketplace', label: family('search') },
            { href: '/', label: family('forCentres') },
            { href: '/parents#programs', label: family('programs') },
          ]
        : [
            { href: '/#features', label: t('cabinet') },
            { href: '/parents', label: t('forParents') },
            { href: '/#pricing', label: t('pricing') },
          ],
    },
    {
      title: t('support'),
      links: [
        { href: '/help', label: t('help') },
        { href: '/b2b/login', label: t('orgLogin') },
        { href: '/privacy', label: t('privacy') },
        { href: '/parents#app', label: t('app') },
      ],
    },
  ]

  return (
    <div className="bg-[#f4f3ef] px-3 pb-3 pt-6 sm:px-6 sm:pb-6 lg:pt-10">
      <div
        data-motion="dark"
        className="[--nm-radius:32px] lg:[--nm-radius:48px] mx-auto max-w-[1392px] rounded-[2rem] text-white lg:rounded-[3rem]"
        style={{
          background: 'radial-gradient(90% 55% at 50% 100%, #2c3d38 0%, transparent 100%), #0f1614',
        }}
      >
        <section
          id={parents ? 'app' : undefined}
          className="scroll-mt-20 px-6 py-16 text-center lg:py-28"
        >
          <h2 className="mx-auto max-w-[900px] text-balance text-[2.125rem] font-medium leading-[1.08] tracking-[-0.02em] sm:text-6xl lg:whitespace-pre-line lg:text-[4rem]">
            {parents ? family('titleStart') : t('titleStart')}{' '}
            <span className="bg-gradient-to-r from-[#9fd0bf] via-[#b7c39c] to-[#d8a66a] bg-clip-text text-transparent">
              {parents ? family('titleAccent') : t('titleAccent')}
            </span>
          </h2>
          <p className="mx-auto mt-8 max-w-[500px] text-lg leading-relaxed text-white/60">
            {parents ? family('text') : t('text')}
          </p>
          {parents ? (
            <StoreLinks size="large" className="mt-10 justify-center" />
          ) : (
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/b2b/register"
                prefetch={false}
                onClick={() => Analytics.pricingRegisterCta()}
                className="nm-btn rounded-full bg-white px-7 py-4 text-[15px] font-semibold text-[#0f1614] hover:bg-[#dce7e3]"
              >
                {t('create')}
              </Link>
              <Link
                href="/b2b/login"
                prefetch={false}
                className="nm-btn rounded-full border border-white/30 bg-white/5 px-8 py-4 text-[15px] font-semibold hover:bg-white/10"
              >
                {t('login')}
              </Link>
            </div>
          )}
        </section>

        <footer id="site-footer" className="mx-6 border-t border-white/10 lg:mx-12">
          <div className="grid gap-10 px-2 py-12 sm:grid-cols-3 lg:grid-cols-[1fr_170px_220px_240px]">
            <div className="sm:col-span-3 lg:col-span-1">
              <Link href="/" className="flex w-fit items-center gap-3">
                <Image src="/Logo.svg" alt="" width={34} height={34} className="rounded-lg" />
                <span className="text-xl font-semibold">Nuroo</span>
              </Link>
              <p className="mt-4 text-white/60">{t('tagline')}</p>
            </div>
            {columns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className="text-sm text-white/55">{column.title}</p>
                <ul className="mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} prefetch={false} className={LINK}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
            <div>
              <p className="text-sm text-white/55">{t('contacts')}</p>
              <ul className="mt-4 space-y-3">
                <li>
                  <a href={`mailto:${SALES_EMAIL}`} className={LINK}>
                    {SALES_EMAIL}
                  </a>
                </li>
                {/* the sales number is for centres */}
                {!parents && (
                  <li>
                    <a
                      href={salesWhatsAppLink(first('firstMessage'))}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => Analytics.landingWhatsAppCta()}
                      className={LINK}
                    >
                      WhatsApp {SALES_PHONE_LABEL}
                    </a>
                  </li>
                )}
                <li>
                  <a
                    href="https://www.instagram.com/nuroo.global/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK}
                  >
                    Instagram
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.linkedin.com/company/nuroo-ai/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK}
                  >
                    LinkedIn
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <p className="border-t border-white/10 px-2 py-6 text-sm text-white/40">
            © {new Date().getFullYear()} Nuroo
          </p>
        </footer>
      </div>

      {scrolled && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed z-50 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-[#2f6457] text-white shadow-lg hover:bg-[#3a6c60]"
          style={{
            bottom: 'max(1rem, env(safe-area-inset-bottom))',
            right: 'max(1rem, env(safe-area-inset-right))',
          }}
          aria-label={t('toTop')}
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
