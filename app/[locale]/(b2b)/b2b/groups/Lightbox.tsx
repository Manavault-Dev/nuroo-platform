import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getMediaTypeFromUrl, proxyUrl } from './submissionMedia'

export function Lightbox({
  url,
  onClose,
  closeHint = '',
  closeLabel = '',
}: {
  url: string
  onClose: () => void
  closeHint?: string
  closeLabel?: string
}) {
  const mediaType = getMediaTypeFromUrl(url)
  const [imageUseDirect, setImageUseDirect] = useState(false)
  const imageSrc = imageUseDirect ? url : proxyUrl(url)

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <button
        onClick={onClose}
        className="absolute top-5 right-5 z-10 flex items-center justify-center w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
        aria-label={closeLabel}
      >
        <X className="w-5 h-5" />
      </button>

      <div
        className="relative max-w-[92vw] max-h-[92vh] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {mediaType === 'video' ? (
          <video
            src={imageSrc}
            controls
            autoPlay
            playsInline
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl"
            style={{ background: '#000' }}
          />
        ) : (
          <img
            src={imageSrc}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onError={() => {
              if (!imageUseDirect) setImageUseDirect(true)
            }}
            className="max-w-full max-h-[88vh] w-auto h-auto object-contain rounded-2xl shadow-2xl select-none"
          />
        )}
      </div>

      <p className="absolute bottom-5 left-1/2 -translate-x-1/2 text-xs text-white/40 pointer-events-none">
        {closeHint}
      </p>
    </div>
  )
}
