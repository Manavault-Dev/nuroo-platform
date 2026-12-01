'use client'

import { useState, useRef, ChangeEvent } from 'react'
import { Loader2, Camera, X, AlertCircle } from 'lucide-react'
import { auth } from '@/lib/firebase/config'
import { AVATAR_ACCEPT, MAX_AVATAR_MB } from '@/components/b2b/settings/settingsModel'

// ─── Avatar uploader component ────────────────────────────────────────────────

export function AvatarUploader({
  currentUrl,
  displayName,
  onUploaded,
}: {
  currentUrl: string
  displayName: string
  uid: string
  onUploaded: (url: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const initial = (displayName || '?').charAt(0).toUpperCase()
  const shownUrl = preview ?? currentUrl

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setError('')

    // Validate type
    if (!file.type.startsWith('image/')) {
      setError('Только изображения (JPEG, PNG, WebP)')
      return
    }
    // Validate size
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      setError(`Файл слишком большой. Максимум ${MAX_AVATAR_MB} МБ`)
      return
    }

    // Show local preview immediately
    const localUrl = URL.createObjectURL(file)
    setPreview(localUrl)

    // Upload via backend → GCS (admin SDK), Firestore stores the URL
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      // Use fetch directly (not apiClient.request) so browser sets the
      // correct multipart/form-data boundary; get token from Firebase auth.
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : null
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101'
      const response = await fetch(`${apiBase}/v1/me/avatar`, {
        method: 'POST',
        body: formData,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error('upload failed')
      const result: { ok: boolean; avatarUrl: string } = await response.json()
      onUploaded(result.avatarUrl)
      setPreview(null) // use the real URL now
    } catch {
      setError('Не удалось загрузить фото. Попробуйте снова.')
      setPreview(null)
    } finally {
      setUploading(false)
      // Reset input so same file can be re-selected
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const handleRemove = () => {
    setPreview(null)
    onUploaded('')
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-3">Фото профиля</label>

      <div className="flex items-center gap-5">
        {/* Avatar circle */}
        <div className="relative flex-shrink-0">
          <div className="w-24 h-24 rounded-full overflow-hidden bg-primary-600 flex items-center justify-center ring-4 ring-white shadow-md">
            {shownUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shownUrl} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              <span className="text-white text-3xl font-bold select-none">{initial}</span>
            )}
          </div>

          {/* Upload overlay button */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="absolute inset-0 rounded-full flex items-center justify-center bg-black/40 opacity-0 hover:opacity-100 transition-opacity cursor-pointer disabled:cursor-not-allowed"
            title="Изменить фото"
          >
            {uploading ? (
              <Loader2 className="w-6 h-6 text-white animate-spin" />
            ) : (
              <Camera className="w-6 h-6 text-white" />
            )}
          </button>
        </div>

        {/* Actions + hints */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-xl hover:bg-primary-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Загрузка...
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" />
                {shownUrl ? 'Изменить фото' : 'Загрузить фото'}
              </>
            )}
          </button>

          {shownUrl && !uploading && (
            <button
              type="button"
              onClick={handleRemove}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 transition-colors"
            >
              <X className="w-4 h-4" />
              Удалить фото
            </button>
          )}

          <p className="text-xs text-gray-400">JPEG, PNG или WebP · до {MAX_AVATAR_MB} МБ</p>
        </div>
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={AVATAR_ACCEPT}
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  )
}
