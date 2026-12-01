'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { apiClient, type ChildDetail, type Guardian, type GuardianInput } from '@/lib/b2b/api'
import {
  AlertCircle,
  Mail,
  Phone,
  Plus,
  Trash2,
  MessageCircle,
  Star,
  ShieldCheck,
  X,
  MapPin,
} from 'lucide-react'
import { relationshipLabel } from '@/components/b2b/child/childFormat'
import { avatarGradient, initials } from '@/components/b2b/child/childAvatar'

// ── Tab: Guardians ────────────────────────────────────────────────────────────

export const RELATIONSHIP_COLORS: Record<string, string> = {
  mother: 'bg-rose-50 text-rose-700 border-rose-100',
  father: 'bg-blue-50 text-blue-700 border-blue-100',
  guardian: 'bg-amber-50 text-amber-700 border-amber-100',
  other: 'bg-gray-100 text-gray-600 border-gray-200',
}

export function GuardianCard({
  guardian,
  onDelete,
  t,
}: {
  guardian: Guardian
  onDelete: (id: string) => void
  t: ReturnType<typeof useTranslations>
}) {
  const [deleting, setDeleting] = useState(false)
  const grad = avatarGradient(guardian.fullName)
  const relLabel = relationshipLabel(guardian.relationship, t) ?? guardian.relationship
  const relColor = RELATIONSHIP_COLORS[guardian.relationship] ?? RELATIONSHIP_COLORS.other

  const handleDelete = async () => {
    if (!confirm(t('deleteGuardianConfirm', { name: guardian.fullName }))) return
    setDeleting(true)
    onDelete(guardian.id)
  }

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 flex items-center gap-4">
        <div
          className={`w-11 h-11 rounded-xl bg-gradient-to-br ${grad} flex items-center justify-center flex-shrink-0 shadow-sm`}
        >
          <span className="text-white font-bold text-sm">{initials(guardian.fullName)}</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-gray-900 text-sm">{guardian.fullName}</p>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${relColor}`}>
              {relLabel}
            </span>
            {guardian.isPrimaryContact && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-full">
                <Star className="w-3 h-3" /> {t('primaryContact')}
              </span>
            )}
            {guardian.isEmergencyContact && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 border border-red-100 px-2 py-0.5 rounded-full">
                <ShieldCheck className="w-3 h-3" /> SOS
              </span>
            )}
          </div>
        </div>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-40"
          title={t('delete')}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {(guardian.phone || guardian.whatsapp || guardian.email || guardian.address) && (
        <div className="px-5 pb-4 flex flex-wrap gap-3">
          {guardian.phone && (
            <a
              href={`tel:${guardian.phone}`}
              className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-teal-700 transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              {guardian.phone}
            </a>
          )}
          {guardian.whatsapp && (
            <a
              href={`https://wa.me/${guardian.whatsapp.replace(/\D/g, '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-green-700 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {guardian.whatsapp}
            </a>
          )}
          {guardian.email && (
            <a
              href={`mailto:${guardian.email}`}
              className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-700 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              {guardian.email}
            </a>
          )}
          {guardian.address && (
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-600">
              <MapPin className="w-3.5 h-3.5" />
              {guardian.address}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function AddGuardianForm({
  orgId,
  childId,
  onAdded,
  t,
}: {
  orgId: string
  childId: string
  onAdded: (g: Guardian) => void
  t: ReturnType<typeof useTranslations>
}) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<GuardianInput>({
    fullName: '',
    relationship: 'mother',
    isPrimaryContact: false,
    isEmergencyContact: false,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (p: Partial<GuardianInput>) => setForm((prev) => ({ ...prev, ...p }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.fullName.trim()) return
    setSaving(true)
    setError('')
    try {
      const g = await apiClient.addChildGuardian(orgId, childId, form)
      onAdded(g)
      setForm({
        fullName: '',
        relationship: 'mother',
        isPrimaryContact: false,
        isEmergencyContact: false,
      })
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('guardianSaveError'))
    } finally {
      setSaving(false)
    }
  }

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border-2 border-dashed border-gray-200 text-sm text-gray-400 hover:border-teal-400 hover:text-teal-600 transition-colors"
      >
        <Plus className="w-4 h-4" /> {t('addGuardian')}
      </button>
    )

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-sm font-semibold text-gray-900">{t('newGuardian')}</h4>
        <button
          onClick={() => setOpen(false)}
          className="text-gray-300 hover:text-gray-500 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1.5">
            {t('guardianFullName')} *
          </label>
          <input
            value={form.fullName}
            onChange={(e) => set({ fullName: e.target.value })}
            placeholder={t('guardianFullNamePlaceholder')}
            required
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1.5">
            {t('relationship')}
          </label>
          <div className="grid grid-cols-4 gap-2">
            {(['mother', 'father', 'guardian', 'other'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => set({ relationship: r })}
                className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                  form.relationship === r
                    ? 'bg-teal-50 border-teal-400 text-teal-700'
                    : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                }`}
              >
                {relationshipLabel(r, t)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">{t('phone')}</label>
            <input
              value={form.phone ?? ''}
              onChange={(e) => set({ phone: e.target.value })}
              placeholder="+996..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">
              {t('whatsapp')}
            </label>
            <input
              value={form.whatsapp ?? ''}
              onChange={(e) => set({ whatsapp: e.target.value })}
              placeholder="+996..."
              className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1.5">Email</label>
          <input
            type="email"
            value={form.email ?? ''}
            onChange={(e) => set({ email: e.target.value })}
            placeholder="example@mail.com"
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <div className="flex gap-4 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isPrimaryContact}
              onChange={(e) => set({ isPrimaryContact: e.target.checked })}
              className="rounded text-primary-500"
            />
            <span className="text-xs text-gray-600">{t('primaryContact')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isEmergencyContact}
              onChange={(e) => set({ isEmergencyContact: e.target.checked })}
              className="rounded text-primary-500"
            />
            <span className="text-xs text-gray-600">{t('emergencyContact')}</span>
          </label>
        </div>
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 py-2 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={saving || !form.fullName.trim()}
            className="flex-1 py-2 rounded-xl bg-primary-500 text-white text-sm font-semibold hover:bg-primary-600 disabled:opacity-50 transition-colors"
          >
            {saving ? t('saving') : t('add')}
          </button>
        </div>
      </form>
    </div>
  )
}

export function GuardiansTab({
  orgId,
  childId,
  childDetail,
  t,
  formatShortDate,
}: {
  orgId: string
  childId: string
  childDetail: ChildDetail
  t: ReturnType<typeof useTranslations>
  formatShortDate: (d: string) => string
}) {
  const [guardians, setGuardians] = useState<Guardian[]>([])
  const [loading, setLoading] = useState(true)
  const parent = childDetail.parentInfo

  useEffect(() => {
    apiClient
      .getChildGuardians(orgId, childId)
      .then(setGuardians)
      .catch(() => {
        /* ignore */
      })
      .finally(() => setLoading(false))
  }, [orgId, childId])

  const handleAdded = (g: Guardian) => setGuardians((prev) => [g, ...prev])
  const handleDelete = async (id: string) => {
    try {
      await apiClient.deleteChildGuardian(orgId, childId, id)
      setGuardians((prev) => prev.filter((g) => g.id !== id))
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      {/* Connected parent from app */}
      {parent && (
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">
            {t('connectedViaApp')}
          </p>
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 flex items-center gap-4">
              <div
                className={`w-11 h-11 rounded-xl bg-gradient-to-br ${avatarGradient(parent.displayName || 'Parent')} flex items-center justify-center flex-shrink-0 shadow-sm`}
              >
                <span className="text-white font-bold text-sm">
                  {initials(parent.displayName || 'PA')}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-gray-900 text-sm">{parent.displayName || '—'}</p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-100 px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full" /> {t('inApp')}
                  </span>
                </div>
                {parent.linkedAt && (
                  <p className="text-xs text-gray-400 mt-0.5">
                    {t('connectedSince')}: {formatShortDate(parent.linkedAt)}
                  </p>
                )}
              </div>
            </div>
            {parent.email && (
              <div className="px-5 pb-4 flex flex-wrap gap-3 border-t border-gray-50 pt-3">
                {parent.email && (
                  <a
                    href={`mailto:${parent.email}`}
                    className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-700 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {parent.email}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manually added guardians */}
      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">
          {t('guardiansContactsTitle')}
        </p>
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-16 bg-white rounded-2xl border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {guardians.map((g) => (
              <GuardianCard key={g.id} guardian={g} onDelete={handleDelete} t={t} />
            ))}
            <AddGuardianForm orgId={orgId} childId={childId} onAdded={handleAdded} t={t} />
          </div>
        )}
      </div>

      {/* No parent connected hint */}
      {!parent && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-800">{t('parentNotConnected')}</p>
              <p className="text-xs text-amber-600 mt-1 leading-relaxed">
                {t('parentNotConnectedHint')}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
