'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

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
