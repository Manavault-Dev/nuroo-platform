'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Loader2, Building2, CheckCircle2, Clock } from 'lucide-react'
import { Analytics } from '@/lib/analytics'
import {
  InstallAndOpen,
  JoinPageBackground,
  useJoinPlatform,
} from '@/components/join/InstallAndOpen'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'

interface InviteInfo {
  orgName: string
  childName: string
  status: 'pending' | 'claimed' | 'pending_review'
}

export default function JoinChildInvitePage() {
  const t = useTranslations('joinPage')
  const { token } = useParams<{ token: string }>()
  const { platform, qrDataUrl } = useJoinPlatform()

  const [invite, setInvite] = useState<InviteInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoading(false)
      setError(true)
      return
    }

    // `via=web` lets the server count this as a parent opening the invite (admin Pulse funnel).
    fetch(`${API_BASE}/v1/invites/child/${token}?via=web`)
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) {
          setInvite({ orgName: data.orgName, childName: data.childName, status: data.status })
        } else {
          setError(true)
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [token])

  const viewedTracked = useRef(false)
  useEffect(() => {
    if (viewedTracked.current || !invite || invite.status !== 'pending' || !platform) return
    viewedTracked.current = true
    Analytics.parentInviteViewed({ platform })
  }, [invite, platform])

  if (loading) {
    return (
      <JoinPageBackground>
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </JoinPageBackground>
    )
  }

  if (error || !invite) {
    return (
      <JoinPageBackground>
        <div className="bg-white rounded-3xl shadow-xl border border-gray-100 max-w-sm w-full p-8 sm:p-10 text-center">
          <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto mb-5 ring-1 ring-gray-100">
            <Building2 className="w-8 h-8 text-gray-400" />
          </div>
          <h1 className="text-lg font-bold text-gray-900 mb-2">{t('linkNotFound')}</h1>
          <p className="text-sm text-gray-500">{t('linkInvalid')}</p>
        </div>
      </JoinPageBackground>
    )
  }

  return (
    <JoinPageBackground>
      <div className="bg-white rounded-3xl shadow-xl border border-gray-100 max-w-sm w-full p-7 sm:p-9 text-center">
        <div className="w-20 h-20 bg-primary-50 rounded-3xl flex items-center justify-center mx-auto mb-5 ring-1 ring-primary-100">
          {invite.status === 'claimed' ? (
            <CheckCircle2 className="w-10 h-10 text-primary-600" />
          ) : invite.status === 'pending_review' ? (
            <Clock className="w-10 h-10 text-amber-500" />
          ) : (
            <Building2 className="w-10 h-10 text-primary-600" />
          )}
        </div>

        <p className="text-xs font-semibold uppercase tracking-wide text-primary-600 mb-2">
          {t('invitedBy', { orgName: invite.orgName })}
        </p>
        <h1 className="text-2xl font-bold text-gray-900 mb-6 tracking-tight">
          {t('connectWith', { childName: invite.childName })}
        </h1>

        {invite.status === 'claimed' ? (
          <p className="text-sm text-gray-500">{t('alreadyClaimed')}</p>
        ) : invite.status === 'pending_review' ? (
          <p className="text-sm text-gray-500">{t('pendingReview')}</p>
        ) : (
          <InstallAndOpen
            platform={platform}
            qrDataUrl={qrDataUrl}
            deepLink={`nuroo://join/${token}`}
            onOpenClick={() =>
              Analytics.parentInviteOpenAppClicked({ platform: platform ?? 'unknown' })
            }
            onStoreClick={(store) =>
              Analytics.parentInviteStoreClicked({ store, platform: platform ?? 'unknown' })
            }
          />
        )}
      </div>
    </JoinPageBackground>
  )
}
