import { getIdToken } from '@/lib/b2b/authClient'

const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

export interface CatalogListing {
  orgId: string
  name: string
  city: string | null
  address: string | null
  description: string | null
  contactPhone: string | null
  whatsappNumber: string | null
  websiteUrl: string | null
  categories: string[]
  logoUrl: string | null
  coverImageUrl: string | null
  photos: string[]
  hasPin: boolean
  createdAt: string | null
}

export interface BulkResult {
  index: number
  name: string
  status: 'created' | 'duplicate' | 'error'
  orgId?: string
  error?: string
}

export async function catalogFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const token = await getIdToken()
  if (!token) throw new Error('Нет сессии — войдите заново')
  const res = await fetch(`${API_URL}${path}`, {
    cache: 'no-store',
    ...options,
    headers: {
      // Fastify rejects a JSON content-type with an empty body (400), which
      // is exactly what DELETE and the transfer POST send.
      ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || res.statusText)
  }
  return res.json()
}

/** Downloads a file from a platform-admin endpoint and hands it to the browser to save. */
export async function adminDownload(path: string, fallbackName: string): Promise<void> {
  const token = await getIdToken()
  if (!token) throw new Error('Нет сессии — войдите заново')
  const res = await fetch(`${API_URL}${path}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || res.statusText)
  }
  const named = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')
  const url = URL.createObjectURL(await res.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = named?.[1] ?? fallbackName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Shrinks a photo in the browser so uploads stay small and fast. */
export async function imageFileToDataUrl(file: File, maxSide = 1600, quality = 0.82) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', quality)
}
