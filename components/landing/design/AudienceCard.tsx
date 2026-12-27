import { ArrowRight } from 'lucide-react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

/** The way from one audience's page to the other's. */
export function AudienceCard({
  namespace = 'landing.design.parents',
  href = '/parents',
}: {
  namespace?: string
  href?: string
}) {
  const t = useTranslations(namespace)

  return (
    <section className="bg-[#f4f3ef] px-3 py-6 text-[#0f1614] sm:px-6 lg:py-10">
      <div className="relative mx-auto max-w-[1272px] overflow-hidden rounded-[2rem] bg-[#e8ebe8] px-7 pt-10 sm:px-14 sm:py-14">
        <div className="max-w-[580px]">
          <p className="text-sm text-[#2f6457]">{t('label')}</p>
          <h2 className="mt-4 text-balance text-3xl font-bold leading-tight tracking-[-0.01em] sm:text-[2.75rem]">
            {t('title')}
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-[#4b524f]">{t('text')}</p>
          <Link
            href={href}
            className="nm-btn mt-7 inline-flex min-h-[52px] items-center gap-3 rounded-full bg-[#0f1614] px-7 py-3 font-semibold text-white hover:bg-[#27332f]"
          >
            {t('open')}
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
        <Image
          data-motion="peek"
          src="/mascot-5.svg"
          alt=""
          width={280}
          height={280}
          className="ml-auto mt-4 h-40 w-40 sm:absolute sm:bottom-0 sm:right-6 sm:mt-0 sm:h-52 sm:w-52 lg:right-12 lg:h-72 lg:w-72"
        />
      </div>
    </section>
  )
}
