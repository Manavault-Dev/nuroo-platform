import type { Metadata } from 'next'

type Props = {
  params: Promise<{ locale: string; code: string }>
  children: React.ReactNode
}

const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

const COPY: Record<
  string,
  { title: (org: string) => string; description: (org: string) => string; fallback: string }
> = {
  ru: {
    title: (org) => `${org} приглашает вас в Nuroo`,
    description: (org) =>
      `Подключитесь к «${org}»: новости, задания и заметки по занятиям — в приложении Nuroo.`,
    fallback: 'Приглашение в Nuroo',
  },
  en: {
    title: (org) => `${org} invites you to Nuroo`,
    description: (org) => `Join ${org}: news, tasks and session notes in the Nuroo app.`,
    fallback: 'Invitation to Nuroo',
  },
  ky: {
    title: (org) => `${org} сизди Nuroo'го чакырат`,
    description: (org) =>
      `«${org}» уюмуна кошулуңуз: жаңылыктар, тапшырмалар жана сабактар жөнүндө жазуулар — Nuroo колдонмосунда.`,
    fallback: 'Nuroo чакыруусу',
  },
}

// The preview card WhatsApp builds from the link: the organization's name and logo,
// so parents recognise who is inviting them before they tap.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, code } = await params
  const copy = COPY[locale] ?? COPY.en
  let org: { orgName: string; logoUrl: string | null } | null = null
  try {
    const res = await fetch(`${API_URL}/join-links/${encodeURIComponent(code)}`, {
      cache: 'no-store',
    })
    if (res.ok) {
      const data = await res.json()
      if (data?.ok) org = { orgName: data.orgName, logoUrl: data.logoUrl ?? null }
    }
  } catch {
    // no preview details — the page itself still works
  }

  const title = org?.orgName ? copy.title(org.orgName) : copy.fallback
  const description = org?.orgName ? copy.description(org.orgName) : undefined

  return {
    title: { absolute: title },
    description,
    // A group link is for one organization's parents, never for search results.
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: 'Nuroo',
      ...(org?.logoUrl ? { images: [{ url: org.logoUrl }] } : {}),
    },
    twitter: { card: org?.logoUrl ? 'summary_large_image' : 'summary', title, description },
  }
}

export default function OrgJoinLayout({ children }: Pick<Props, 'children'>) {
  return children
}
