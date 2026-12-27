'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { ArrowRight, Menu, X } from 'lucide-react'
import { clsx } from 'clsx'
import { useTranslations } from 'next-intl'
import { LocaleSwitcher } from '@/components/layout/LocaleSwitcher'
import { Link } from '@/i18n/navigation'
import { onest } from './font'

const CENTRE_LINKS = [
  { href: '/#start', key: 'found' },
  { href: '/#features', key: 'cabinet' },
  { href: '/#pricing', key: 'pricing' },
  { href: '/#faq', key: 'faq' },
] as const

const PARENT_LINKS = [
  { href: '/marketplace', key: 'search' },
  { href: '/parents#checkin', key: 'checkin' },
  { href: '/parents#programs', key: 'programs' },
  { href: '/parents#how', key: 'how' },
] as const

/**
 * The dark bar of the new design. It gets a ground of its own once the hero scrolls away.
 * A centre is offered a cabinet and a log-in; a parent is offered the app.
 */
export function CentreHeader({ parents = false }: { parents?: boolean }) {
  const t = useTranslations('landing.design.header')
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const links = parents ? PARENT_LINKS : CENTRE_LINKS
  const other = parents
    ? ({ href: '/', key: 'forCentres' } as const)
    : ({ href: '/parents', key: 'parents' } as const)
  const main = parents
    ? ({ href: '/parents#app', key: 'download' } as const)
    : ({ href: '/b2b/register', key: 'create' } as const)

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 10)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <header
      className={clsx(
        onest.className,
        'fixed inset-x-0 top-0 z-50 text-white transition-colors duration-200',
        (scrolled || open) && 'bg-[#0f1614]/95 backdrop-blur-md'
      )}
    >
      <nav
        className={clsx(
          'mx-auto flex max-w-[1272px] items-center justify-between gap-3 px-6 transition-all',
          scrolled ? 'py-3' : 'py-5 lg:py-7'
        )}
      >
        <div className="flex items-center gap-4 xl:gap-7">
          <Link
            href={parents ? '/parents' : '/'}
            className="flex items-center gap-2.5 text-xl font-bold"
          >
            <Image
              src="/Logo.svg"
              alt=""
              width={34}
              height={34}
              priority
              className="rounded-full"
            />
            Nuroo
          </Link>
          <Link
            href={other.href}
            prefetch={false}
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-white/5 px-3.5 py-1.5 text-sm font-medium hover:bg-white/10 lg:inline-flex"
          >
            {t(other.key)}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="hidden items-center rounded-full border border-white/20 bg-white/5 px-1.5 py-1 lg:flex">
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              prefetch={false}
              className="whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm text-white/70 hover:text-white xl:px-4"
            >
              {t(link.key)}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2 lg:gap-3 xl:gap-5">
          <LocaleSwitcher inverse />
          {!parents && (
            <Link
              href="/b2b/login"
              prefetch={false}
              className="hidden text-sm font-medium text-white/85 hover:text-white lg:block"
            >
              {t('login')}
            </Link>
          )}
          <Link
            href={main.href}
            prefetch={false}
            className="nm-btn hidden whitespace-nowrap rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#0f1614] hover:bg-[#f4f3ef] lg:block xl:px-7"
          >
            {t(main.key)}
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-label={t('menu')}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/5 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="space-y-1 px-6 pb-6 lg:hidden">
          {[other, ...links].map((link) => (
            <Link
              key={link.key}
              href={link.href}
              prefetch={false}
              onClick={() => setOpen(false)}
              className="block py-2.5 text-base text-white/80"
            >
              {t(link.key)}
            </Link>
          ))}
          <div className="flex gap-3 pt-3">
            <Link
              href={main.href}
              prefetch={false}
              onClick={() => setOpen(false)}
              className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#0f1614]"
            >
              {t(main.key)}
            </Link>
            {!parents && (
              <Link
                href="/b2b/login"
                prefetch={false}
                className="rounded-full border border-white/25 px-5 py-3 text-sm font-semibold"
              >
                {t('login')}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
