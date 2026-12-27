import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { clsx } from 'clsx'
import { onest } from '@/components/landing/design/font'
import { Link } from '@/i18n/navigation'

/** The designer's three circles: letters and their colours. */
const CIRCLES = ['bg-[#dfeae6] text-[#35695b]', 'bg-[#bcc59f]', 'bg-[#0f1614] text-white']

interface AuthShellProps {
  /** The big words on the left: a dark first line and a green second one. */
  headline: string
  accent: string
  lead: string
  /** The three circles and the line about who keeps bookings here. */
  proof?: boolean
  /** On a phone, where the left side is not shown: the mascot and the headline over the form. */
  phoneIntro?: boolean
  prompt?: string
  linkLabel?: string
  linkHref?: string
  /** Replaces the top-right link, e.g. for someone who is already signed in. */
  account?: React.ReactNode
  children: React.ReactNode
}

/** The frame shared by sign-in, registration and password recovery. */
export function AuthShell(props: AuthShellProps) {
  const t = useTranslations('b2b.auth')
  const { headline, accent, lead, proof, phoneIntro, prompt, linkLabel, linkHref } = props
  const { account, children } = props

  return (
    <div
      className={`${onest.className} relative flex min-h-screen flex-col overflow-x-hidden bg-[#f4f3ef] text-[#0f1614]`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(42% 60% at 76% 48%, rgba(142,199,182,0.3), transparent 100%)',
        }}
      />

      <header className="relative flex items-center justify-between gap-4 px-6 py-6 lg:px-12">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold">
          <Image src="/Logo.svg" alt="" width={34} height={34} priority className="rounded-full" />
          Nuroo
        </Link>
        {account ?? (
          <p className="text-right text-sm text-[#6b736f]">
            <span className="hidden sm:inline">{prompt} </span>
            <Link href={linkHref ?? '/'} className="font-semibold text-[#35695b] hover:underline">
              {linkLabel}
            </Link>
          </p>
        )}
      </header>

      <main className="relative mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-10 px-6 py-6 lg:grid-cols-[1fr_400px] lg:pl-[72px] lg:pr-12 xl:pl-[104px] xl:pr-[140px]">
        <div className="hidden lg:block">
          <p className="max-w-[600px] text-balance text-[3.25rem] font-medium leading-[1.08] tracking-[-0.02em] xl:text-[4rem]">
            {headline}
            <span className="block text-[#35695b]">{accent}</span>
          </p>
          <p className="mt-7 max-w-[340px] text-lg leading-relaxed text-[#4b524f]">{lead}</p>
          {proof && (
            <div className="mt-14 flex items-center gap-3">
              <span className="flex shrink-0 -space-x-2.5" aria-hidden="true">
                {[...t('proofLetters')].map((letter, i) => (
                  <span
                    key={i}
                    className={clsx(
                      'flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#f4f3ef] text-xs font-semibold',
                      CIRCLES[i]
                    )}
                  >
                    {letter}
                  </span>
                ))}
              </span>
              <p className="max-w-[290px] text-sm leading-snug text-[#6b736f]">{t('proof')}</p>
            </div>
          )}
        </div>
        <div className="mx-auto w-full max-w-[400px]">
          {phoneIntro && (
            <div className="mb-6 lg:hidden">
              <Image src="/mascot-3.svg" alt="" width={60} height={68} loading="eager" />
              <p className="mt-3 text-[1.75rem] font-medium leading-[1.12] tracking-[-0.02em]">
                {headline}
                <span className="block text-[#35695b]">{accent}</span>
              </p>
              <p className="mt-2 text-[15px] text-[#6b736f]">{t('audience')}</p>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* beside the headline on a narrower screen, towards the form on a wide one */}
      <Image
        src="/mascot-5.svg"
        alt=""
        width={96}
        height={124}
        loading="eager"
        className="pointer-events-none absolute bottom-[92px] left-1/2 hidden -translate-x-full lg:block min-[1360px]:translate-x-2"
      />

      <footer className="relative flex items-center justify-between gap-4 px-6 py-6 text-xs text-[#6b736f] lg:px-12">
        <span>© {new Date().getFullYear()} Nuroo</span>
        <nav className="flex gap-5">
          <Link href="/help" prefetch={false} className="hover:text-[#0f1614]">
            {t('help')}
          </Link>
          <Link href="/privacy" prefetch={false} className="hover:text-[#0f1614]">
            {t('privacy')}
          </Link>
        </nav>
      </footer>
    </div>
  )
}
