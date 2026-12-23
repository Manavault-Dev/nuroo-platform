import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import {
  About,
  CENTRE_FAQ,
  CentreFeatures,
  Faq,
  StartSteps,
} from '@/components/landing/CentreSections'
import { ParentsBand } from '@/components/landing/ParentsBand'
import { Pricing } from '@/components/landing/Pricing'
import { SpecialistsHero } from '@/components/landing/SpecialistsHero'
import { StickyWhatsApp } from '@/components/landing/StickyWhatsApp'
import { Footer } from '@/components/layout/Footer'
import { getAbsoluteUrl, getSiteUrl } from '@/lib/seo/site'

type Props = { params: Promise<{ locale: string }> }

const BASE = getSiteUrl()

const LOCALE_META = {
  ru: {
    title: 'Nuroo | Программа для детского центра: посещаемость, оплаты, расписание',
    description:
      'Управляйте детским центром без таблиц: посещаемость, оплаты и долги, расписание, онлайн-запись и новости родителям. 30 дней бесплатно.',
    keywords: [
      'программа для детского центра',
      'CRM для детского центра',
      'учёт посещаемости детского центра',
      'учёт оплат в кружке',
      'расписание и запись детский центр',
      'программа для детского сада Бишкек',
      'Nuroo',
    ],
    ogLocale: 'ru_RU',
  },
  en: {
    title: 'Nuroo | Software for children’s centres: attendance, payments, schedule',
    description:
      'Run your children’s centre without spreadsheets: attendance, payments and debts, schedule, online booking and news to parents. 30 days free.',
    keywords: [
      'childcare centre software',
      'children centre management',
      'attendance tracking for kids centre',
      'tuition payment tracking',
      'class booking software',
      'Nuroo',
    ],
    ogLocale: 'en_US',
  },
  ky: {
    title: 'Nuroo | Балдар борбору үчүн программа: катышуу, төлөм, график',
    description:
      'Балдар борборун таблицасыз башкарыңыз: катышуу, төлөмдөр жана карыздар, график, онлайн жазылуу жана ата-энелерге жаңылыктар. 30 күн акысыз.',
    keywords: [
      'балдар борбору программасы',
      'катышууну эсепке алуу',
      'төлөмдөрдү эсепке алуу',
      'Nuroo',
    ],
    ogLocale: 'ky_KG',
  },
} as const

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const locale = params.locale
  const meta = LOCALE_META[locale as keyof typeof LOCALE_META] ?? LOCALE_META.en
  const alternateLocales = (['ru', 'en', 'ky'] as const)
    .filter((l) => l !== locale)
    .map((l) => LOCALE_META[l].ogLocale)

  return {
    title: { absolute: meta.title },
    description: meta.description,
    keywords: [...meta.keywords],
    alternates: {
      canonical: `${BASE}/${locale}`,
      languages: {
        ru: getAbsoluteUrl('/ru'),
        en: getAbsoluteUrl('/en'),
        ky: getAbsoluteUrl('/ky'),
        'x-default': getAbsoluteUrl('/ru'),
      },
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: `${BASE}/${locale}`,
      locale: meta.ogLocale,
      alternateLocale: alternateLocales,
    },
    twitter: {
      title: meta.title,
      description: meta.description,
    },
  }
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${BASE}/#organization`,
      name: 'Nuroo',
      url: BASE,
      logo: { '@type': 'ImageObject', url: getAbsoluteUrl('/logo.png'), width: 512, height: 512 },
      description:
        'Software for children’s development centres: attendance, payments, schedule, booking and parent communication.',
      foundingDate: '2024',
      legalName: 'ОсОО «Nuroo»',
      address: { '@type': 'PostalAddress', addressLocality: 'Бишкек', addressCountry: 'KG' },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'sales',
        telephone: '+996554119999',
        email: 'contact@usenuroo.com',
      },
      areaServed: ['KG', 'RU', 'KZ', 'UZ'],
    },
    {
      '@type': 'WebSite',
      '@id': `${BASE}/#website`,
      url: BASE,
      name: 'Nuroo',
      inLanguage: ['ru', 'en', 'ky'],
      publisher: { '@id': `${BASE}/#organization` },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${BASE}/#software`,
      name: 'Nuroo',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, iOS, Android',
      description:
        'Attendance, payments, schedule, online booking and parent news for children’s centres.',
      publisher: { '@id': `${BASE}/#organization` },
      areaServed: ['KG', 'RU', 'KZ', 'UZ'],
    },
  ],
}

export default async function Home(props: Props) {
  const params = await props.params
  setRequestLocale(params.locale)
  const faq = await getTranslations('landing.centre.faq')
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: CENTRE_FAQ.map((n) => ({
      '@type': 'Question',
      name: faq(`q${n}`),
      acceptedAnswer: { '@type': 'Answer', text: faq(`a${n}`) },
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, faqLd]) }}
      />
      <div className="bg-white dark:bg-gray-900 min-w-0 overflow-x-hidden">
        <SpecialistsHero />
        <CentreFeatures />
        <StartSteps />
        <ParentsBand />
        <About />
        <Faq />
        <Pricing />
        <Footer />
        <StickyWhatsApp />
      </div>
    </>
  )
}
