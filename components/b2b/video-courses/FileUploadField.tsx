'use client'

import { useRef } from 'react'
import { File, X, Loader2, Upload } from 'lucide-react'
import { labelClass } from '@/components/ui/Field'

// ---------- modals ----------

export function FileUploadField({
  label,
  accept,
  hint,
  fileUrl,
  fileName,
  uploading,
  error,
  icon: Icon,
  onUpload,
  onClear,
}: {
  label: string
  accept: string
  hint: string
  fileUrl?: string | null
  fileName?: string | null
  uploading: boolean
  error?: string | null
  icon: React.ElementType
  onUpload: (file: File) => void
  onClear: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onUpload(file)
          e.target.value = ''
        }}
      />
      {fileUrl ? (
        <div className="flex items-center gap-2 px-4 py-3 border border-gray-200 rounded-2xl bg-gray-50">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-gray-500 shadow-sm">
            <Icon className="w-4 h-4" />
          </span>
          <a
            href={fileUrl}
            target="_blank"
            rel="noreferrer"
            className="flex-1 text-sm text-gray-700 truncate hover:underline"
          >
            {fileName || fileUrl.split('/').pop()}
          </a>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-xs text-primary-600 hover:underline shrink-0"
          >
            Заменить
          </button>
          <button
            type="button"
            onClick={onClear}
            className="p-1 hover:bg-gray-200 rounded text-gray-400 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-5 border-2 border-dashed border-gray-300 rounded-lg text-gray-400 hover:border-primary-400 hover:text-primary-600 transition-colors disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Upload className="w-5 h-5" />
          )}
          <span className="text-sm">{uploading ? 'Загрузка...' : 'Выберите файл'}</span>
          <span className="text-xs">{hint}</span>
        </button>
      )}
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  )
}
