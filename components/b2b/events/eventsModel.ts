export function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const MAX = 600
      const scale = img.width > MAX ? MAX / img.width : 1
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.55))
    }
    img.onerror = reject
    img.src = url
  })
}

export const API = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

export interface OrgEvent {
  id: string
  title: string
  description: string
  date: string
  endDate: string | null
  location: string
  city: string | null
  format: 'online' | 'offline' | 'hybrid'
  price: number
  currency: string
  spotsTotal: number
  registeredCount: number
  status: 'draft' | 'published' | 'cancelled'
  coverUrl: string | null
}

export interface Registration {
  uid: string
  displayName: string | null
  email: string | null
  phone: string | null
  registeredAt: string
}

export const EMPTY_FORM = {
  title: '',
  description: '',
  date: '',
  endDate: '',
  location: '',
  city: '',
  format: 'offline' as OrgEvent['format'],
  price: 0,
  currency: 'KGS',
  spotsTotal: 0,
  status: 'draft' as OrgEvent['status'],
  coverUrl: '',
}

export const FORMAT_OPTIONS = [
  { value: 'offline', label: 'Офлайн' },
  { value: 'online', label: 'Онлайн' },
  { value: 'hybrid', label: 'Гибрид' },
]

export const STATUS_OPTIONS = [
  { value: 'draft', label: 'Черновик' },
  { value: 'published', label: 'Опубликовано' },
  { value: 'cancelled', label: 'Отменено' },
]
