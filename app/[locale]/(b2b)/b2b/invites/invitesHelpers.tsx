'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export interface ChildInvite {
  childId: string
  childName: string
  groupLabel: string | null
  token: string
  link: string
  status: 'pending' | 'claimed' | 'pending_review'
}

export function ChildInviteQr({ link }: { link: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(link, { width: 160, margin: 1 })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [link])

  if (!dataUrl) {
    return <div className="w-[160px] h-[160px] bg-gray-100 rounded-lg animate-pulse" />
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dataUrl} alt="QR" className="w-[160px] h-[160px] rounded-lg" />
}

export interface InviteCode {
  inviteCode: string
  expiresAt: string
  role?: 'specialist' | 'org_admin' | 'admin'
  maxUses?: number | null
  orgId?: string
  type?: 'specialist' | 'parent'
}

export function valueOrDefault(value: number | null | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export type TabKey = 'group' | 'child' | 'parent' | 'specialist'
