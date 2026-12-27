import { Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { SectionLine } from './SectionLine'

/** The page also gives these to search engines, so the list lives in one place. */
export const DESIGN_FAQ = [1, 2, 3, 4, 5, 6, 7] as const

/** Block 04: the questions a director asks. Plain <details>, so it opens without scripts. */
export function DesignFaq({
  namespace = 'landing.design.faq',
  numbers = DESIGN_FAQ,
  titleKey = 'title',
  number = 4,
}: {
  namespace?: string
  numbers?: readonly number[]
  titleKey?: string
  /** `null` for a page where this block is not one of the numbered ones. */
  number?: number | null
}) {
  const t = useTranslations(namespace)

  return (
    <section id="faq" className="scroll-mt-20 bg-[#f4f3ef] py-12 text-[#0f1614] lg:py-20">
      <div className="mx-auto max-w-[1272px] px-6">
        <SectionLine label={t('label')} number={number ?? undefined} />

        <div data-motion="rise" className="mt-10 grid items-start gap-8 lg:grid-cols-2">
          <h2 className="text-[2.125rem] font-medium leading-[1.05] tracking-[-0.02em] sm:text-5xl xl:text-[3.375rem]">
            {t(titleKey)}
          </h2>
          <div className="border-t border-[#0f1614]/10">
            {numbers.map((n) => (
              <details
                key={n}
                name={namespace}
                open={n === 1}
                className="group border-b border-[#0f1614]/10"
              >
                <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-6 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{t(`q${n}`)}</span>
                  <Plus
                    className="h-5 w-5 shrink-0 transition-transform duration-[350ms] ease-[ease] group-open:rotate-45"
                    aria-hidden="true"
                  />
                </summary>
                <p className="nm-answer -mt-1 pb-7 leading-relaxed text-[#4b524f]">{t(`a${n}`)}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
