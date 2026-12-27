import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PARENT_FAQ } from '@/components/landing/CentreSections'
import { AudienceCard } from '@/components/landing/design/AudienceCard'
import { Closing } from '@/components/landing/design/Closing'
import { DesignFaq } from '@/components/landing/design/Faq'
import { onest } from '@/components/landing/design/font'
import { AppScreens } from '@/components/landing/design/parents/AppScreens'
import { CheckInBlock } from '@/components/landing/design/parents/CheckIn'
import { ParentsDesignHero } from '@/components/landing/design/parents/Hero'
import { HowItWorks } from '@/components/landing/design/parents/HowItWorks'
import { Nuri } from '@/components/landing/design/parents/Nuri'
import { Programs } from '@/components/landing/design/parents/Programs'
import { TwoClicks } from '@/components/landing/design/parents/TwoClicks'
import { ScrollMotion } from '@/components/landing/design/ScrollMotion'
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
      <div className={`${onest.className} min-w-0 overflow-x-clip bg-[#f4f3ef]`}>
        <ScrollMotion />
        <ParentsDesignHero />
        <AppScreens />
        <CheckInBlock />
        <TwoClicks />
        <Programs />
        <HowItWorks />
        <Nuri />
        <DesignFaq
          namespace="landing.forParents.faq"
          numbers={PARENT_FAQ}
          titleKey="heading"
          number={null}
        />
        <AudienceCard namespace="landing.design.family.specialists" href="/" />
        <Closing parents />
      </div>
    </>
  )
}
