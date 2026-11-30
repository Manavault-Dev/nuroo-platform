'use client'

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, CheckCircle2, ImagePlus, Loader2, Play, ShieldCheck, X } from 'lucide-react'
import {
  MAX_PHOTOS,
  MAX_PHOTO_BYTES,
  MAX_VIDEOS,
  MAX_VIDEO_BYTES,
  PHOTO_TYPES,
  VIDEO_TYPES,
  formatDuration,
  type PhotoEligibility,
} from '@/lib/b2b/orgPosts'
import type { DraftPhoto } from './usePhotoUploads'

export type ConsentState = 'idle' | 'checking' | 'failed' | PhotoEligibility

interface Props {
  photos: DraftPhoto[]
  onAdd: (files: File[]) => number
  onRemove: (localId: string) => void
  consent: ConsentState
  isAdmin: boolean
  onOpenConsents?: () => void
}

/** The photos part of the composer: pick, see, remove — and whether they may be sent. */
export function ComposerPhotos({
  photos,
  onAdd,
  onRemove,
  consent,
  isAdmin,
  onOpenConsents,
}: Props) {
  const t = useTranslations('b2b.pages.news')
  const uid = useId()
  const input = useRef<HTMLInputElement>(null)
  const [overflow, setOverflow] = useState(false)
  const full = photos.length >= MAX_PHOTOS

  const pick = (list: FileList | null) => {
    if (!list || list.length === 0) return
    setOverflow(onAdd([...list]) > 0)
    if (input.current) input.current.value = '' // allow picking the same file again
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold text-gray-900 mb-1">{t('photosTitle')}</legend>
      <p className="text-xs text-gray-500 mb-3">
        {t('photosHint', {
          max: MAX_PHOTOS,
          size: Math.round(MAX_PHOTO_BYTES / (1024 * 1024)),
          videos: MAX_VIDEOS,
          videoSize: Math.round(MAX_VIDEO_BYTES / (1024 * 1024)),
        })}
      </p>

      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {photos.map((photo) => (
          <li key={photo.localId} className="relative aspect-square">
            {photo.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo.previewUrl}
                alt=""
                className={`w-full h-full object-cover rounded-xl ${photo.status === 'error' ? 'opacity-40' : ''}`}
              />
            ) : (
              <div
                className={`w-full h-full rounded-xl bg-gray-800 ${photo.status === 'error' ? 'opacity-40' : ''}`}
              />
            )}
            {photo.kind === 'video' && (
              <>
                <span
                  className="absolute inset-0 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="rounded-full bg-black/55 p-2 text-white">
                    <Play className="w-4 h-4 fill-current" />
                  </span>
                </span>
                {formatDuration(photo.duration) && (
                  <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
                    {formatDuration(photo.duration)}
                  </span>
                )}
              </>
            )}
            {photo.status === 'uploading' && (
              <div className="absolute inset-0 rounded-xl bg-white/60 flex flex-col items-center justify-center gap-1">
                <Loader2
                  className="w-5 h-5 animate-spin text-primary-600"
                  aria-label={t('photoUploading')}
                />
                {photo.kind === 'video' && (
                  <span className="text-xs font-semibold text-primary-700 tabular-nums">
                    {Math.round((photo.progress ?? 0) * 100)}%
                  </span>
                )}
              </div>
            )}
            {photo.status === 'error' && (
              <p
                role="alert"
                className="absolute inset-x-1 bottom-1 rounded-md bg-red-600 px-1.5 py-1 text-[11px] leading-tight text-white"
              >
                {t(`photoErrors.${photo.error ?? 'failed'}`)}
              </p>
            )}
            <button
              type="button"
              onClick={() => onRemove(photo.localId)}
              aria-label={t('removePhoto')}
              className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-gray-900 text-white shadow hover:bg-black"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}

        {!full && (
          <li className="aspect-square">
            <label
              htmlFor={`${uid}-photos`}
              className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors focus-within:ring-2 focus-within:ring-primary-500"
            >
              <ImagePlus className="w-5 h-5" aria-hidden="true" />
              <span className="text-xs font-medium">{t('addPhotos')}</span>
              <input
                id={`${uid}-photos`}
                ref={input}
                type="file"
                multiple
                accept={[...PHOTO_TYPES, ...VIDEO_TYPES].join(',')}
                className="sr-only"
                onChange={(e) => pick(e.target.files)}
              />
            </label>
          </li>
        )}
      </ul>

      {photos.some((p) => p.status !== 'ready') && (
        <p role="status" className="mt-2 text-xs text-gray-500">
          {t('photosFixFirst')}
        </p>
      )}

      {overflow && (
        <p role="status" className="mt-2 text-xs text-amber-700">
          {t('photosLimit', { max: MAX_PHOTOS })}
        </p>
      )}

      {photos.length > 0 && (
        <div className="mt-3" aria-live="polite">
          {consent === 'checking' && (
            <p className="flex items-center gap-2 text-xs text-gray-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('consentChecking')}
            </p>
          )}
          {consent === 'failed' && (
            <p role="alert" className="flex items-center gap-2 text-xs text-red-600">
              <AlertTriangle className="w-3.5 h-3.5" /> {t('consentCheckFailed')}
            </p>
          )}
          {typeof consent === 'object' && consent.eligible && (
            <p className="flex items-center gap-2 text-xs text-green-700">
              <CheckCircle2 className="w-3.5 h-3.5" /> {t('consentOk')}
            </p>
          )}
          {typeof consent === 'object' && !consent.eligible && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="flex items-start gap-2 text-sm font-medium text-amber-900">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                {t('consentMissing', { missing: consent.missing, total: consent.total })}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {isAdmin ? t('consentMissingAdmin') : t('consentMissingStaff')}
              </p>
              {isAdmin && onOpenConsents && (
                <button
                  type="button"
                  onClick={onOpenConsents}
                  className="mt-2 text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950"
                >
                  {t('openConsents')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </fieldset>
  )
}
