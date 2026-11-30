'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Loader2, Building2 } from 'lucide-react'
import { Analytics } from '@/lib/analytics'
import {
  InstallAndOpen,
  JoinPageBackground,
  useJoinPlatform,
} from '@/components/join/InstallAndOpen'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'

interface OrgInfo {
  orgName: string
  logoUrl: string | null
}

// The organization's group link — the one a specialist posts in the parents'
// chat. Parents finish in the app: they enter their child's name and date of
// birth there, so this page only has to say who is inviting and get them to the app.
export default function JoinOrganizationPage() {
  const t = useTranslations('joinPage')
  const { code } = useParams<{ code: string }>()
  const { platform, qrDataUrl } = useJoinPlatform()

  const [org, setOrg] = useState<OrgInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!code) {
      setLoading(false)
      setError(true)
      return
    }
    fetch(`${API_BASE}/v1/join-links/${encodeURIComponent(code)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) setOrg({ orgName: data.orgName, logoUrl: data.logoUrl ?? null })
        else setError(true)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [code])

  const viewedTracked = useRef(false)
  useEffect(() => {
    if (viewedTracked.current || !org || !platform) return
    viewedTracked.current = true
    Analytics.parentJoinLinkViewed({ platform })
  }, [org, platform])

  if (loading) {
    return (
      <JoinPageBackground>
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </JoinPageBackground>
    )
  }

  if (error || !org) {
    return (
      <JoinPageBackground>
        <div className="bg-white rounded-3xl shadow-xl border border-gray-100 max-w-sm w-full p-8 sm:p-10 text-center">
          <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto mb-5 ring-1 ring-gray-100">
            <Building2 className="w-8 h-8 text-gray-400" />
          </div>
          <h1 className="text-lg font-bold text-gray-900 mb-2">{t('linkNotFound')}</h1>
          <p className="text-sm text-gray-500">{t('orgLinkInvalid')}</p>
        </div>
      </JoinPageBackground>
    )
  }

  return (
    <JoinPageBackground>
      <div className="bg-white rounded-3xl shadow-xl border border-gray-100 max-w-sm w-full p-7 sm:p-9 text-center">
        <div className="w-20 h-20 bg-primary-50 rounded-3xl flex items-center justify-center mx-auto mb-5 ring-1 ring-primary-100 overflow-hidden">
          {org.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logoUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <Building2 className="w-10 h-10 text-primary-600" />
          )}
        </div>

        <p className="text-xs font-semibold uppercase tracking-wide text-primary-600 mb-2">
          {t('orgInvitedBy', { orgName: org.orgName })}
        </p>
        <h1 className="text-2xl font-bold text-gray-900 mb-2 tracking-tight">{t('orgHeading')}</h1>
        <p className="text-sm text-gray-500 mb-6">{t('orgSubheading')}</p>

        <InstallAndOpen
          platform={platform}
          qrDataUrl={qrDataUrl}
          deepLink={`nuroo://join/org/${code}`}
          onOpenClick={() =>
            Analytics.parentJoinLinkOpenAppClicked({ platform: platform ?? 'unknown' })
          }
          onStoreClick={(store) =>
            Analytics.parentJoinLinkStoreClicked({ store, platform: platform ?? 'unknown' })
          }
        />
      </div>
    </JoinPageBackground>
  )
}
