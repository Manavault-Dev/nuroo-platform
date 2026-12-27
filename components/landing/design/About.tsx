import { MessageCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { salesWhatsAppLink } from '@/lib/contacts'

/**
 * Who the director would be trusting. Not on the designer's page: it is ours, drawn in the same
 * style. The legal name and address are the offer's own.
 */
export function DesignAbout() {
  const t = useTranslations('landing.centre.about')
  const first = useTranslations('landing.specialists')

  return (
    <section id="about" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <div className="flex justify-between border-t border-[#0f1614]/60 pt-4 text-sm">
          <p>{t('eyebrow')}</p>
        </div>

        <div data-motion="rise" className="mt-10 grid items-start gap-8 lg:grid-cols-2">
          <h2 className="max-w-[540px] text-balance text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl xl:text-[3.375rem]">
            {t('title')} {t('accent')}
          </h2>
          <div>
            <p className="text-lg leading-relaxed text-[#4b524f]">{t('text')}</p>
            <a
              href={salesWhatsAppLink(first('firstMessage'))}
              target="_blank"
              rel="noopener noreferrer"
              className="nm-btn mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0f1614] px-6 font-semibold text-white hover:bg-[#27332f]"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              {first('whatsapp')}
            </a>
            <address className="mt-8 border-t border-[#0f1614]/10 pt-5 text-sm not-italic text-[#6b736f]">
              {t('company')} · {t('address')}
            </address>
            <p className="mt-3 flex flex-wrap gap-5 text-sm font-semibold">
              <Link href="/privacy" prefetch={false} className="underline underline-offset-4">
                {t('privacy')}
              </Link>
              <Link href="/legal/terms" prefetch={false} className="underline underline-offset-4">
                {t('terms')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
