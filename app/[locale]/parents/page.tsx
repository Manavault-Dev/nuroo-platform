import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Faq, PARENT_FAQ } from '@/components/landing/CentreSections'
import { ParentsHero } from '@/components/landing/ParentsHero'
import {
  Areas,
  Assistant,
  GetTheApp,
  InTheApp,
  NotADiagnosis,
  ParentSteps,
} from '@/components/landing/ParentsSections'
import { Footer } from '@/components/layout/Footer'
import { getAbsoluteUrl } from '@/lib/seo/site'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params
  const t = await getTranslations({ locale, namespace: 'landing.forParents.meta' })
  const title = t('title')
  const description = t('description')
  const url = getAbsoluteUrl(`/${locale}/parents`)

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: {
        ru: getAbsoluteUrl('/ru/parents'),
        en: getAbsoluteUrl('/en/parents'),
        ky: getAbsoluteUrl('/ky/parents'),
        'x-default': getAbsoluteUrl('/ru/parents'),
      },
    },
    openGraph: { title, description, url, type: 'website', siteName: 'Nuroo' },
    twitter: { title, description },
  }
}

export default async function ParentsPage(props: Props) {
  const { locale } = await props.params
  setRequestLocale(locale)
  const faq = await getTranslations('landing.forParents.faq')
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: PARENT_FAQ.map((n) => ({
      '@type': 'Question',
      name: faq(`q${n}`),
      acceptedAnswer: { '@type': 'Answer', text: faq(`a${n}`) },
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />
      <div className="min-w-0 overflow-x-hidden bg-white dark:bg-gray-900">
        <ParentsHero />
        <Assistant />
        <ParentSteps />
        <Areas />
        <InTheApp />
        <NotADiagnosis />
        <GetTheApp />
        <Faq namespace="landing.forParents.faq" numbers={PARENT_FAQ} />
        <Footer />
      </div>
    </>
  )
}
