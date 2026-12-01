'use client'

import Image from 'next/image'
import { Loader2, ImagePlus, X } from 'lucide-react'
import type { OrganizationCtx } from './useOrganizationPage'

export function GallerySection({ ctx }: { ctx: OrganizationCtx }) {
  const {
    galleryInputRef,
    galleryPhotos,
    handleGalleryUpload,
    removeGalleryPhoto,
    uploadingPhoto,
  } = ctx

  return (
    <>
      {/* Gallery photos */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">Галерея фотографий</h3>
            <p className="text-sm text-gray-500 mt-0.5">
              Фото центра для карточки в маркетплейсе — до 8 штук
            </p>
          </div>
          <button
            type="button"
            disabled={uploadingPhoto || galleryPhotos.length >= 8}
            onClick={() => galleryInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors"
          >
            {uploadingPhoto ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImagePlus className="w-4 h-4" />
            )}
            {uploadingPhoto ? 'Загружаем...' : 'Добавить фото'}
          </button>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleGalleryUpload}
          />
        </div>

        {galleryPhotos.length === 0 ? (
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="w-full border-2 border-dashed border-gray-200 rounded-xl p-8 flex flex-col items-center gap-2 text-gray-400 hover:border-primary-300 hover:text-primary-500 transition-colors"
          >
            <ImagePlus className="w-8 h-8" />
            <span className="text-sm">Нажмите, чтобы добавить фото</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {galleryPhotos.map((url) => (
              <div
                key={url}
                className="relative group aspect-video rounded-xl overflow-hidden bg-gray-100"
              >
                <Image
                  src={url}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="(max-width: 640px) 50vw, 25vw"
                />
                <button
                  type="button"
                  onClick={() => removeGalleryPhoto(url)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 bg-black/60 hover:bg-red-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {galleryPhotos.length < 8 && (
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="aspect-video rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center text-gray-400 hover:border-primary-300 hover:text-primary-500 transition-colors"
              >
                <ImagePlus className="w-6 h-6" />
              </button>
            )}
          </div>
        )}
        <p className="mt-3 text-xs text-gray-400">{galleryPhotos.length}/8 фото</p>
      </div>
    </>
  )
}
