'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import {
  catalogFetch,
  imageFileToDataUrl,
  type BulkResult,
  type CatalogListing,
} from '@/components/b2b/admin/catalogApi'

const MAX_PHOTOS = 8

const inputClass =
  'block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  )
}

/**
 * Edits an existing catalog listing, or — with `listing={null}` — creates a new one
 * with its logo, cover and gallery in one go (the paste/CSV import has no pictures).
 */
export function CatalogEditModal({
  listing,
  onClose,
  onSaved,
}: {
  listing: CatalogListing | null
  onClose: () => void
  /** `warning` is set when the listing was saved but something secondary failed. */
  onSaved: (warning?: string) => void
}) {
  const isCreate = listing === null
  const [form, setForm] = useState({
    name: listing?.name ?? '',
    city: listing?.city ?? '',
    address: listing?.address ?? '',
    contactPhone: listing?.contactPhone ?? '',
    whatsappNumber: listing?.whatsappNumber ?? '',
    websiteUrl: listing?.websiteUrl ?? '',
    categories: listing?.categories.join(', ') ?? '',
    description: listing?.description ?? '',
  })
  const [logo, setLogo] = useState<string | null>(listing?.logoUrl ?? null)
  const [cover, setCover] = useState<string | null>(listing?.coverImageUrl ?? null)
  const [photos, setPhotos] = useState<string[]>(listing?.photos ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const pickOne =
    (setter: (v: string) => void) => async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (file) setter(await imageFileToDataUrl(file))
    }

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - photos.length)
    e.target.value = ''
    const urls = await Promise.all(files.map((f) => imageFileToDataUrl(f)))
    setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS))
  }

  const splitCategories = (value: string) =>
    value
      .split(/[,;]/)
      .map((c) => c.trim())
      .filter(Boolean)

  const create = async () => {
    const row: Record<string, unknown> = { name: form.name.trim() }
    for (const key of [
      'city',
      'address',
      'contactPhone',
      'whatsappNumber',
      'websiteUrl',
      'description',
    ] as const) {
      const value = form[key].trim()
      if (value) row[key] = value
    }
    const categories = splitCategories(form.categories)
    if (categories.length > 0) row.categories = categories
    if (logo) row.logoUrl = logo

    const res = await catalogFetch<{ results: BulkResult[] }>('/admin/orgs/import/bulk', {
      method: 'POST',
      body: JSON.stringify({ rows: [row] }),
    })
    const result = res.results[0]
    if (!result || result.status === 'error') {
      throw new Error(result?.error || 'Не удалось создать организацию')
    }
    if (result.status === 'duplicate') {
      throw new Error('Организация с таким названием и адресом уже есть в каталоге')
    }

    // The import takes the logo; cover and gallery are added right after, onto the
    // listing it just created. The listing exists either way, so a failure here is
    // reported as a warning instead of an error (a retry would only hit "duplicate").
    if (result.orgId && (cover || photos.length > 0)) {
      try {
        await catalogFetch(`/admin/orgs/${result.orgId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(cover ? { coverImageUrl: cover } : {}),
            ...(photos.length > 0 ? { photos } : {}),
          }),
        })
      } catch {
        return 'Организация создана, но обложку и фото загрузить не удалось. Добавьте их через «Редактировать».'
      }
    }
    return undefined
  }

  const update = async (current: CatalogListing) => {
    // Only send what changed: a changed address triggers a new map lookup, and
    // unchanged images must not be uploaded again.
    const body: Record<string, unknown> = {}
    const text = (key: keyof typeof form, original: string | null) => {
      if (form[key] !== (original ?? '')) body[key] = form[key]
    }
    text('name', current.name)
    text('city', current.city)
    text('address', current.address)
    text('contactPhone', current.contactPhone)
    text('whatsappNumber', current.whatsappNumber)
    text('websiteUrl', current.websiteUrl)
    text('description', current.description)
    if (form.categories !== current.categories.join(', ')) {
      body.categories = splitCategories(form.categories)
    }
    if (logo !== current.logoUrl) body.logoUrl = logo ?? ''
    if (cover !== current.coverImageUrl) body.coverImageUrl = cover ?? ''
    if (JSON.stringify(photos) !== JSON.stringify(current.photos)) body.photos = photos

    if (Object.keys(body).length > 0) {
      await catalogFetch(`/admin/orgs/${current.orgId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    }
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const warning = isCreate ? await create() : (await update(listing), undefined)
      onSaved(warning)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  // Rendered into <body>: the dashboard content sits in its own stacking
  // context (`isolate`), which would otherwise leave the sidebar on top.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-gray-900">
            {isCreate ? 'Добавить организацию' : 'Редактировать карточку'}
          </h3>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <Field label="Название">
            <input className={inputClass} value={form.name} onChange={set('name')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Город">
              <input className={inputClass} value={form.city} onChange={set('city')} />
            </Field>
            <Field label="Адрес (по нему ставится точка на карте)">
              <input className={inputClass} value={form.address} onChange={set('address')} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Телефон">
              <input
                className={inputClass}
                value={form.contactPhone}
                onChange={set('contactPhone')}
              />
            </Field>
            <Field label="WhatsApp">
              <input
                className={inputClass}
                value={form.whatsappNumber}
                onChange={set('whatsappNumber')}
              />
            </Field>
          </div>
          <Field label="Сайт">
            <input className={inputClass} value={form.websiteUrl} onChange={set('websiteUrl')} />
          </Field>
          <Field label="Категории (через запятую)">
            <input className={inputClass} value={form.categories} onChange={set('categories')} />
          </Field>
          <Field label="Описание">
            <textarea
              rows={4}
              className={inputClass}
              value={form.description}
              onChange={set('description')}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['Логотип', logo, setLogo],
                ['Обложка', cover, setCover],
              ] as const
            ).map(([label, value, setter]) => (
              <div key={label}>
                <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
                <div className="flex items-center gap-2">
                  {value ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={value}
                      alt={label}
                      className="w-14 h-14 rounded-lg object-cover border"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-gray-100 border" />
                  )}
                  <label className="cursor-pointer text-sm text-primary-600 hover:underline">
                    Выбрать
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={pickOne((v) => setter(v))}
                    />
                  </label>
                  {value && (
                    <button
                      type="button"
                      onClick={() => setter(null)}
                      className="text-gray-400 hover:text-red-500"
                      aria-label={`Убрать: ${label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <span className="block text-xs font-medium text-gray-600 mb-1">
              Фото ({photos.length}/{MAX_PHOTOS})
            </span>
            <div className="flex flex-wrap gap-2">
              {photos.map((url, i) => (
                <div key={`${i}-${url.slice(-12)}`} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="w-16 h-16 rounded-lg object-cover border" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                    className="absolute -top-1.5 -right-1.5 bg-white border rounded-full p-0.5 text-gray-500 hover:text-red-500"
                    aria-label="Убрать фото"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className="w-16 h-16 flex items-center justify-center rounded-lg border border-dashed text-gray-400 hover:text-primary-600 cursor-pointer">
                  <ImagePlus className="w-5 h-5" />
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={addPhotos}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-lg">
            Отмена
          </button>
          <button
            onClick={save}
            disabled={saving || !form.name.trim()}
            className="flex items-center gap-2 px-5 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isCreate ? 'Добавить в маркетплейс' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
