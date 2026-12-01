import { getTranslations } from 'next-intl/server'
import { Search, Star, CalendarCheck, RefreshCw } from 'lucide-react'

const ICONS = [Search, Star, CalendarCheck, RefreshCw]

// Each step has its own colour: a parent finds their way by colour first.
const STEP_TONES = [
  {
    tile: 'bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-300',
    label: 'text-teal-600 dark:text-teal-400',
  },
  {
    tile: 'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300',
    label: 'text-violet-600 dark:text-violet-400',
  },
  {
    tile: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300',
    label: 'text-amber-600 dark:text-amber-400',
  },
  {
    tile: 'bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-300',
    label: 'text-sky-600 dark:text-sky-400',
  },
]

export async function HowItWorks() {
  const t = await getTranslations('landing.howItWorks')

  return (
    <section
      id="solution-section"
      className="py-20 md:py-28 bg-gradient-to-b from-white to-teal-50/40 dark:from-gray-950 dark:to-gray-950"
    >
      <div className="container-custom">
        <div className="text-center mb-14">
          <span className="inline-block text-xs font-semibold uppercase tracking-widest text-teal-600 dark:text-teal-400 mb-3">
            {t('eyebrow')}
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-4">
            {t('title')}
          </h2>
          <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto text-base md:text-lg">
            {t('subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {([1, 2, 3, 4] as const).map((step) => {
            const Icon = ICONS[step - 1]
            const tone = STEP_TONES[step - 1]
            return (
              <div key={step} className="relative">
                {step < 4 && (
                  <div className="hidden lg:block absolute top-8 left-[calc(100%-16px)] w-8 border-t-2 border-dashed border-gray-200 dark:border-gray-700 z-10" />
                )}
                <div className="h-full rounded-3xl border border-gray-100 bg-white p-7 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900">
                  <div
                    className={`mb-5 flex h-16 w-16 items-center justify-center rounded-2xl ${tone.tile}`}
                  >
                    <Icon className="h-7 w-7" />
                  </div>
                  <div className={`mb-2 text-xs font-bold uppercase tracking-widest ${tone.label}`}>
                    {t('stepLabel')} {step}
                  </div>
                  <h3 className="font-bold text-gray-900 dark:text-white mb-2 text-lg">
                    {t(`step${step}Title`)}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                    {t(`step${step}Desc`)}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
