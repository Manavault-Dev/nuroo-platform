'use client'

import { ImagePlus, X } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { ImageFilePreview } from '@/components/ui/ImageFilePreview'
import type { NewCohortCtx } from './useNewCohortPage'

export function CohortCoverCard({ ctx }: { ctx: NewCohortCtx }) {
  const { coverInputRef, coverFile, handleCoverChange, removeCover } = ctx

  return (
    <>
      {/* Cover image */}
      <div className="bg-white border border-gray-100 rounded-3xl shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="flex items-center gap-3 text-base font-bold text-gray-900">
          <IconBadge icon={ImagePlus} tone="amber" size="sm" />
          Обложка группы
        </h2>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleCoverChange}
        />
        {coverFile ? (
          <div className="relative w-full h-48 rounded-2xl overflow-hidden border border-gray-100">
            <ImageFilePreview
              file={coverFile}
              label="Обложка"
              failedText="Не удалось показать предпросмотр. Файл всё равно будет загружен."
            />
            <button
              type="button"
              onClick={removeCover}
              className="absolute top-2 right-2 p-2 bg-white/90 hover:bg-white rounded-xl shadow text-gray-700 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="absolute bottom-2 right-2 px-3.5 py-2 bg-white/90 hover:bg-white rounded-xl shadow text-xs font-semibold text-gray-700 transition-colors"
            >
              Заменить
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="w-full h-40 border-2 border-dashed border-gray-200 rounded-2xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-primary-400 hover:text-primary-500 transition-colors"
          >
            <ImagePlus className="w-7 h-7" />
            <span className="text-sm">Добавить обложку</span>
            <span className="text-xs">JPG, PNG, WebP — до 8 МБ</span>
          </button>
        )}
      </div>
    </>
  )
}
