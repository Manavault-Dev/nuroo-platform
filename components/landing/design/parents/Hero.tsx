import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { ParentsHeroMock } from './HeroMock'
import { StoreLinks } from './StoreLinks'

/** First screen of the page for parents, after the designer's "Parents" frame. */
export function ParentsDesignHero() {
  const t = useTranslations('landing.design.family.hero')

  return (
    <section
      className="relative overflow-hidden text-white"
      style={{
        background:
          'radial-gradient(80% 90% at 0% 100%, #1d4a3f 0%, transparent 62%), radial-gradient(70% 75% at 100% 0%, #3b301b 0%, transparent 65%), #0f1614',
      }}
    >
      <div className="mx-auto grid max-w-[1272px] items-center gap-10 px-6 pb-16 pt-28 lg:min-h-[860px] lg:grid-cols-[1.05fr_1fr] lg:pt-32">
        <div>
          <p className="nm-load text-sm text-[#7fb3a3]">{t('kicker')}</p>
          <h1 className="nm-load [--nm-delay:0.08s] mt-5 max-w-[600px] text-[2.25rem] font-medium leading-[1.06] tracking-[-0.02em] sm:text-6xl xl:text-[4.5rem]">
            {t('titleStart')}{' '}
            <span className="bg-gradient-to-r from-[#9fd0bf] via-[#b7c39c] to-[#d8a66a] bg-clip-text text-transparent">
              {t('titleAccent')}
            </span>
          </h1>
          <p className="nm-load [--nm-delay:0.16s] mt-7 max-w-[500px] text-lg leading-relaxed text-white/60">
            {t('subtitle')}
          </p>
          <div className="nm-load [--nm-delay:0.24s] mt-10 flex flex-col gap-3 text-center sm:flex-row sm:flex-wrap">
            <Link
              href="/marketplace"
              prefetch={false}
              className="nm-btn rounded-full bg-white px-7 py-4 text-[15px] font-semibold text-[#0f1614] hover:bg-[#f4f3ef]"
            >
              {t('find')}
            </Link>
            <Link
              href="/parents#checkin"
              prefetch={false}
              className="nm-btn rounded-full border border-white/30 bg-white/5 px-8 py-4 text-[15px] font-semibold hover:bg-white/10"
            >
              {t('checkin')}
            </Link>
          </div>
          <StoreLinks className="nm-load [--nm-delay:0.32s] mt-7 justify-center sm:justify-start" />
        </div>

        <div className="nm-load-side mx-auto w-full max-w-[640px]">
          <ParentsHeroMock />
        </div>
      </div>
    </section>
  )
}
