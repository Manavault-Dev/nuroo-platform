'use client'

import { useEffect, useState } from 'react'
import {
  Save,
  User,
  Loader2,
  Briefcase,
  Eye,
  EyeOff,
  CheckCircle2,
  Info,
  AlertCircle,
} from 'lucide-react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { SPECIALIZATIONS, SpecialistForm } from '@/components/b2b/settings/settingsModel'
import { AvatarUploader } from '@/components/b2b/settings/AvatarUploader'

// ─── Specialist marketplace profile section ───────────────────────────────────

export function SpecialistProfileSection({
  uid,
  defaultName,
  linkedOrgId,
  linkedOrgName,
}: {
  uid: string
  defaultName: string
  linkedOrgId: string
  linkedOrgName: string
}) {
  const [form, setForm] = useState<SpecialistForm>({
    isPublic: false,
    fullName: defaultName,
    specialization: '',
    customSpecialization: '',
    bio: '',
    avatarUrl: '',
    linkedOrgId,
    linkedOrgName,
  })
  const [loadingProfile, setLoadingProfile] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  // Load current Firestore specialist doc
  useEffect(() => {
    if (!db || !uid) {
      setLoadingProfile(false)
      return
    }
    getDoc(doc(db, 'specialists', uid))
      .then((snap) => {
        if (snap.exists()) {
          const d = snap.data() as Record<string, any>
          const spec = d.specialization ?? ''
          const isCustom = spec && !SPECIALIZATIONS.includes(spec)
          setForm({
            isPublic: d.isPublic === true,
            fullName: d.fullName ?? defaultName,
            specialization: isCustom ? 'Другое' : spec,
            customSpecialization: isCustom ? spec : '',
            bio: d.bio ?? '',
            avatarUrl: d.avatarUrl ?? '',
            linkedOrgId: d.linkedOrgId ?? linkedOrgId,
            linkedOrgName: d.linkedOrgName ?? linkedOrgName,
          })
        }
      })
      .catch(() => {})
      .finally(() => setLoadingProfile(false))
  }, [uid, defaultName, linkedOrgId, linkedOrgName])

  const effectiveSpecialization =
    form.specialization === 'Другое' ? form.customSpecialization : form.specialization

  const handleSave = async () => {
    if (!db) return
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      await setDoc(
        doc(db, 'specialists', uid),
        {
          isPublic: form.isPublic,
          fullName: form.fullName || defaultName,
          specialization: effectiveSpecialization,
          bio: form.bio,
          avatarUrl: form.avatarUrl,
          linkedOrgId: form.linkedOrgId || linkedOrgId,
          linkedOrgName: form.linkedOrgName || linkedOrgName,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      )
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch {
      setError('Не удалось сохранить профиль. Попробуйте снова.')
    } finally {
      setSaving(false)
    }
  }

  if (loadingProfile) {
    return (
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="animate-pulse space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-full bg-gray-200" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/3" />
              <div className="h-8 bg-gray-100 rounded w-1/2" />
            </div>
          </div>
          <div className="h-10 bg-gray-100 rounded" />
          <div className="h-24 bg-gray-100 rounded" />
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-primary-600" />
            Профиль специалиста
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            Ваш публичный профиль на маркетплейсе Nuroo — родители найдут вас и запишутся.
          </p>
        </div>

        {/* Visibility toggle */}
        <button
          type="button"
          onClick={() => setForm((f) => ({ ...f, isPublic: !f.isPublic }))}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all border flex-shrink-0 ${
            form.isPublic
              ? 'bg-primary-50 text-primary-700 border-primary-200 hover:bg-primary-100'
              : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
          }`}
        >
          {form.isPublic ? (
            <>
              <Eye className="w-4 h-4" />
              Виден
            </>
          ) : (
            <>
              <EyeOff className="w-4 h-4" />
              Скрыт
            </>
          )}
        </button>
      </div>

      {/* Info banner */}
      {form.isPublic && (
        <div className="mb-6 flex items-start gap-3 bg-primary-50 border border-primary-100 rounded-xl px-4 py-3">
          <Info className="w-4 h-4 text-primary-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-primary-700">
            Ваш профиль виден всем родителям в приложении Nuroo. Они смогут записаться к вам на
            консультацию.
          </p>
        </div>
      )}

      <div className="space-y-6">
        {/* ── Avatar ── */}
        <AvatarUploader
          currentUrl={form.avatarUrl}
          displayName={form.fullName || defaultName}
          uid={uid}
          onUploaded={(url) => setForm((f) => ({ ...f, avatarUrl: url }))}
        />

        <div className="border-t border-gray-100" />

        {/* ── Full name ── */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Отображаемое имя</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <User className="h-4 w-4 text-gray-400" />
            </div>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Айгуль Бектурова"
              className="block w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>
        </div>

        {/* ── Specialization ── */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Специализация</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Briefcase className="h-4 w-4 text-gray-400" />
            </div>
            <select
              value={form.specialization}
              onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
              className="block w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white appearance-none"
            >
              <option value="">— выберите специализацию —</option>
              {SPECIALIZATIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          {form.specialization === 'Другое' && (
            <input
              type="text"
              value={form.customSpecialization}
              placeholder="Введите вашу специализацию"
              onChange={(e) => setForm((f) => ({ ...f, customSpecialization: e.target.value }))}
              className="mt-2 block w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          )}
        </div>

        {/* ── Bio ── */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            О себе{' '}
            <span className="font-normal text-gray-400">({form.bio.length}/300 символов)</span>
          </label>
          <textarea
            value={form.bio}
            onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value.slice(0, 300) }))}
            rows={4}
            placeholder="Расскажите о вашем опыте, методах работы и о том, чем вы можете помочь..."
            className="block w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 resize-none"
          />
        </div>

        {/* ── Linked org (read-only) ── */}
        {linkedOrgName && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Место работы</label>
            <div className="flex items-center gap-3 px-3 py-3 border border-gray-200 rounded-xl bg-gray-50">
              <div className="w-9 h-9 rounded-xl bg-primary-100 flex items-center justify-center flex-shrink-0">
                <Briefcase className="w-4 h-4 text-primary-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">{linkedOrgName}</p>
                <p className="text-xs text-gray-400">Подтянуто из вашей организации</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Card preview ── */}
        <div className="rounded-xl border-2 border-dashed border-gray-200 p-4 bg-gray-50">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">
            Превью карточки
          </p>
          <div className="flex items-start gap-4">
            {/* Avatar */}
            <div className="w-14 h-14 rounded-full overflow-hidden bg-primary-600 flex items-center justify-center flex-shrink-0 ring-2 ring-white shadow">
              {form.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.avatarUrl} alt="preview" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white text-xl font-bold select-none">
                  {(form.fullName || defaultName || '?').charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 text-sm leading-tight">
                {form.fullName || defaultName || 'Ваше имя'}
              </p>
              {effectiveSpecialization && (
                <span className="inline-block mt-1 px-2.5 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full border border-blue-100">
                  {effectiveSpecialization}
                </span>
              )}
              {linkedOrgName && (
                <p className="text-xs text-gray-500 mt-1.5 flex items-center gap-1">
                  <span className="text-base">🏢</span>
                  {linkedOrgName}
                </p>
              )}
              {form.bio && (
                <p className="text-xs text-gray-500 mt-1.5 line-clamp-2 leading-relaxed">
                  {form.bio}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Feedback */}
        {saved && (
          <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 px-4 py-3 rounded-xl text-sm">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            Профиль специалиста сохранён и опубликован на маркетплейсе!
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {/* Save */}
        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-semibold hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Сохранение...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Сохранить профиль
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
