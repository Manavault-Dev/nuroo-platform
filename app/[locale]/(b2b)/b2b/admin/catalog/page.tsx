'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { db as _db } from '@/lib/firebase/config'
import { doc, getDoc, type Firestore } from 'firebase/firestore'
import {
  Building2,
  Check,
  Copy,
  ImagePlus,
  Key,
  Loader2,
  MapPinOff,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import {
  catalogFetch,
  type BulkResult,
  type CatalogListing,
} from '@/components/b2b/admin/catalogApi'
import { CatalogEditModal } from '@/components/b2b/admin/CatalogEditModal'
import { parseCatalogRows, type CatalogRow } from '@/lib/b2b/catalogImport'
import { useAlert } from '@/components/ui/AlertDialog'

// db is undefined during SSR — all usage is client-only (guarded by useEffect)
const db = _db as Firestore

const BATCH_SIZE = 50

interface ImportSummary {
  created: number
  duplicates: number
  failed: number
  failures: string[]
}

// Marketplace catalog for Nuroo staff: add organizations without creating an
// account for each one, then hand a listing to its real owner with a one-time
// code once they agree to work with Nuroo.
export default function CatalogAdminPage() {
  const { alert, confirm } = useAlert()
  const { user } = useAuth()
  const router = useRouter()

  const [checking, setChecking] = useState(true)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [listings, setListings] = useState<CatalogListing[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const [pasted, setPasted] = useState('')
  const [importing, setImporting] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  const [editing, setEditing] = useState<CatalogListing | null>(null)
  const [creating, setCreating] = useState(false)
  const [transfer, setTransfer] = useState<{
    name: string
    code: string
    expiresAt: string
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!user) return
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.uid))
        const data = snap.data() as Record<string, unknown> | undefined
        if (data?.platformRole === 'platform_admin') setIsPlatformAdmin(true)
        else router.replace('/b2b')
      } catch {
        router.replace('/b2b')
      } finally {
        setChecking(false)
      }
    })()
  }, [user, router])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await catalogFetch<{ organizations: CatalogListing[] }>('/admin/orgs/unclaimed')
      setListings(
        res.organizations.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      )
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить список')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isPlatformAdmin) void load()
  }, [isPlatformAdmin, load])

  const parsed = useMemo(() => (pasted.trim() ? parseCatalogRows(pasted) : null), [pasted])

  const readFile = async (file: File) => setPasted(await file.text())

  const runImport = async (rows: CatalogRow[]) => {
    setImporting(true)
    setSummary(null)
    const total: ImportSummary = { created: 0, duplicates: 0, failed: 0, failures: [] }
    try {
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE)
        const res = await catalogFetch<{
          created: number
          duplicates: number
          failed: number
          results: BulkResult[]
        }>('/admin/orgs/import/bulk', { method: 'POST', body: JSON.stringify({ rows: batch }) })
        total.created += res.created
        total.duplicates += res.duplicates
        total.failed += res.failed
        res.results
          .filter((r) => r.status === 'error')
          .forEach((r) => total.failures.push(`${r.name}: ${r.error}`))
      }
      setPasted('')
    } catch (err) {
      total.failures.push(err instanceof Error ? err.message : 'Ошибка загрузки')
    } finally {
      setSummary(total)
      setImporting(false)
      void load()
    }
  }

  const createTransfer = async (listing: CatalogListing) => {
    setBusyId(listing.orgId)
    try {
      const res = await catalogFetch<{ transfer: { code: string; expiresAt: string } }>(
        `/admin/orgs/${listing.orgId}/transfer`,
        { method: 'POST' }
      )
      setTransfer({ name: listing.name, ...res.transfer })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось создать код', { type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (listing: CatalogListing) => {
    const ok = await confirm(`Удалить «${listing.name}» из маркетплейса? Это нельзя отменить.`, {
      title: 'Удалить из маркетплейса',
      confirmLabel: 'Удалить',
      cancelLabel: 'Отмена',
    })
    if (!ok) return
    setBusyId(listing.orgId)
    try {
      await catalogFetch(`/admin/orgs/${listing.orgId}`, { method: 'DELETE' })
      setListings((prev) => prev.filter((l) => l.orgId !== listing.orgId))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось удалить', { type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const copyCode = async () => {
    if (!transfer) return
    try {
      await navigator.clipboard.writeText(transfer.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Скопируйте код вручную:', transfer.code)
    }
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q
      ? listings.filter((l) =>
          `${l.name} ${l.city ?? ''} ${l.address ?? ''}`.toLowerCase().includes(q)
        )
      : listings
  }, [listings, search])

  if (checking) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    )
  }
  if (!isPlatformAdmin) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <p className="text-sm text-gray-500 mb-6">
        Карточки без владельца: сразу видны в маркетплейсе, аккаунт для каждой не нужен. Когда
        организация согласится работать с Nuroo, создайте код передачи и отправьте ей.
      </p>

      <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-semibold text-gray-900">Добавить организацию</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              По одной — с логотипом, обложкой и галереей фото. Списком — ниже.
            </p>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700"
          >
            <ImagePlus className="w-4 h-4" />
            Добавить с фото
          </button>
        </div>
        <h3 className="text-sm font-medium text-gray-800 mb-1">Загрузить списком</h3>
        <p className="text-xs text-gray-500 mb-3">
          Вставьте строки из Excel или Google Sheets (первая строка: Название, Город, Адрес,
          Телефон, WhatsApp, Сайт, Категории, Описание) или выберите файл CSV. Повторная загрузка
          безопасна: уже существующие организации пропускаются.
        </p>
        <textarea
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          rows={5}
          placeholder={'Название\tГород\tАдрес\tТелефон\nСолнышко\tБишкек\tЧуй 1\t+996 555 111 222'}
          className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm text-primary-600 hover:underline cursor-pointer">
            Выбрать файл CSV
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void readFile(file)
              }}
            />
          </label>
          {parsed && (
            <span className="text-sm text-gray-600">
              Готово к загрузке: <b>{parsed.rows.length}</b>
              {parsed.errors.length > 0 && `, пропущено: ${parsed.errors.length}`}
            </span>
          )}
          <button
            onClick={() => parsed && void runImport(parsed.rows)}
            disabled={importing || !parsed || parsed.rows.length === 0}
            className="ml-auto flex items-center gap-2 px-5 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            {importing && <Loader2 className="w-4 h-4 animate-spin" />}
            {importing ? 'Загружаем…' : 'Добавить в маркетплейс'}
          </button>
        </div>
        {parsed && parsed.errors.length > 0 && (
          <ul className="mt-3 text-xs text-amber-700 list-disc pl-5 space-y-0.5">
            {parsed.errors.slice(0, 8).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {summary && (
          <div className="mt-3 text-sm bg-green-50 border border-green-200 text-green-800 rounded-lg px-3 py-2">
            Добавлено: {summary.created} · уже были: {summary.duplicates} · ошибок: {summary.failed}
            {summary.failures.length > 0 && (
              <ul className="mt-1 text-xs text-red-700 list-disc pl-5">
                {summary.failures.slice(0, 8).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="font-semibold text-gray-900">Без владельца ({listings.length})</h2>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск"
          aria-label="Поиск по каталогу"
          className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm w-48"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : loadError ? (
        <p className="text-red-500 text-sm">{loadError}</p>
      ) : visible.length === 0 ? (
        <p className="text-gray-400 text-sm">Пока пусто.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((l) => (
            <div
              key={l.orgId}
              className="flex items-center gap-3 bg-white rounded-2xl border border-gray-100 p-3"
            >
              {l.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={l.logoUrl}
                  alt=""
                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                />
              ) : (
                <Building2 className="w-10 h-10 p-2 text-gray-300 bg-gray-50 rounded-lg shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm text-gray-900 truncate">{l.name}</p>
                <p className="text-xs text-gray-500 truncate">
                  {[l.city, l.address, l.whatsappNumber || l.contactPhone]
                    .filter(Boolean)
                    .join(' · ') || 'нет контактов'}
                </p>
              </div>
              {l.address && !l.hasPin && (
                <span title="Адрес не найден на карте" className="text-amber-500 shrink-0">
                  <MapPinOff className="w-4 h-4" />
                </span>
              )}
              <div className="flex gap-1 shrink-0">
                <button
                  onClick={() => setEditing(l)}
                  title="Редактировать"
                  aria-label="Редактировать"
                  className="p-2 rounded-lg text-gray-500 hover:bg-gray-50"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => void createTransfer(l)}
                  disabled={busyId === l.orgId}
                  title="Передать владельцу"
                  aria-label="Передать владельцу"
                  className="p-2 rounded-lg text-primary-600 hover:bg-primary-50 disabled:opacity-50"
                >
                  {busyId === l.orgId ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Key className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={() => void remove(l)}
                  disabled={busyId === l.orgId}
                  title="Удалить"
                  aria-label="Удалить"
                  className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(editing || creating) && (
        <CatalogEditModal
          listing={editing}
          onClose={() => {
            setEditing(null)
            setCreating(false)
          }}
          onSaved={(warning) => {
            setEditing(null)
            setCreating(false)
            void load()
            if (warning) alert(warning, { type: 'warning' })
          }}
        />
      )}

      {transfer &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setTransfer(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="bg-white rounded-xl shadow-xl max-w-md w-full p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-bold text-gray-900">Код передачи</h3>
                <button
                  onClick={() => setTransfer(null)}
                  aria-label="Закрыть"
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                «{transfer.name}»: отправьте код владельцу. Он входит в бизнес-аккаунт Nuroo
                (usenuroo.com/b2b) и вводит код при присоединении к организации: после этого он
                становится администратором и ему запускается пробный период. Действует до{' '}
                {new Date(transfer.expiresAt).toLocaleDateString('ru-RU')}, работает один раз.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-gray-50 border border-gray-300 rounded-lg px-4 py-3 text-2xl font-bold tracking-wider">
                  {transfer.code}
                </code>
                <button
                  onClick={() => void copyCode()}
                  aria-label="Копировать код"
                  className="w-12 h-12 flex items-center justify-center bg-primary-100 hover:bg-primary-200 text-primary-700 rounded-lg"
                >
                  {copied ? (
                    <Check className="w-5 h-5 text-green-600" />
                  ) : (
                    <Copy className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
