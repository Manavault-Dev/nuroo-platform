'use client'

import { useState } from 'react'
import Image from 'next/image'
import {
  MapPin,
  ArrowRight,
  Wifi,
  Users,
  Calendar,
  X,
  Clock,
  CheckCircle2,
  Phone,
  Baby,
} from 'lucide-react'
import { getIdToken } from '@/lib/b2b/authClient'
import { API_URL, FORMAT_COLORS, PublicCohort } from '@/components/marketplace/marketplaceTypes'

export function ProgramCard({ cohort }: { cohort: PublicCohort }) {
  const startDate = new Date(cohort.startDate).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
  })
  const ageLabel =
    cohort.ageMin != null
      ? cohort.ageMax != null
        ? `${cohort.ageMin}–${cohort.ageMax} лет`
        : `от ${cohort.ageMin} лет`
      : null
  const spotsLow = cohort.spotsLeft > 0 && cohort.spotsLeft <= 5
  const [enrollOpen, setEnrollOpen] = useState(false)

  return (
    <>
      {enrollOpen && <EnrollModal cohort={cohort} onClose={() => setEnrollOpen(false)} />}
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col">
        {/* Cover */}
        <div className="h-32 bg-gradient-to-br from-primary-500 to-primary-700 relative overflow-hidden">
          {cohort.coverUrl && (
            <Image
              src={cohort.coverUrl}
              alt=""
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-black/25" />
          <span
            className={`absolute top-2 left-2 flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${FORMAT_COLORS[cohort.format] ?? FORMAT_COLORS.hybrid}`}
          >
            {cohort.format === 'online' ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <MapPin className="w-3 h-3" />
            )}
            {cohort.format === 'online'
              ? 'Онлайн'
              : cohort.format === 'offline'
                ? 'Офлайн'
                : 'Гибрид'}
          </span>
          {spotsLow && (
            <span className="absolute top-2 right-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full">
              Осталось {cohort.spotsLeft}!
            </span>
          )}
        </div>

        <div className="p-4 flex flex-col flex-1">
          {cohort.orgName && (
            <p className="text-xs text-primary-600 dark:text-primary-400 font-semibold mb-1">
              {cohort.orgName}
            </p>
          )}
          <h3 className="font-bold text-gray-900 dark:text-white text-base leading-snug mb-3">
            {cohort.title}
          </h3>

          {/* Details grid */}
          <div className="space-y-1.5 mb-4 text-sm text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary-500 flex-shrink-0" />
              <span>
                Старт: <strong className="text-gray-700 dark:text-gray-200">{startDate}</strong>
              </span>
            </div>
            {cohort.schedule && (
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary-500 flex-shrink-0" />
                <span>{cohort.schedule}</span>
              </div>
            )}
            {ageLabel && (
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary-500 flex-shrink-0" />
                <span>{ageLabel}</span>
              </div>
            )}
            {(cohort.city || cohort.format === 'online') && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary-500 flex-shrink-0" />
                <span>{cohort.format === 'online' ? 'Онлайн' : cohort.city}</span>
              </div>
            )}
            {cohort.spotsLeft > 0 && (
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary-500 flex-shrink-0" />
                <span className={spotsLow ? 'text-red-500 font-semibold' : ''}>
                  Осталось {cohort.spotsLeft}{' '}
                  {cohort.spotsLeft === 1 ? 'место' : cohort.spotsLeft < 5 ? 'места' : 'мест'}
                </span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="mt-auto flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-800">
            <div>
              <span
                className={`font-bold text-lg ${cohort.price === 0 ? 'text-primary-600' : 'text-gray-900 dark:text-white'}`}
              >
                {cohort.price === 0
                  ? 'Бесплатно'
                  : `${cohort.price.toLocaleString('ru-RU')} ${cohort.currency}`}
              </span>
              {cohort.price > 0 && <span className="text-gray-400 text-xs ml-1">/ мес.</span>}
            </div>
            <button
              onClick={() => setEnrollOpen(true)}
              className="flex items-center gap-1.5 bg-primary-600 hover:bg-primary-700 active:scale-95 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-all"
            >
              Записаться <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ─── Enroll Modal ─────────────────────────────────────────────────────────────

export function EnrollModal({ cohort, onClose }: { cohort: PublicCohort; onClose: () => void }) {
  const [childName, setChildName] = useState('')
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isChildren =
    (cohort as any).targetAudience !== 'parents' && (cohort as any).targetAudience !== 'specialists'
  const participantLabel = isChildren ? 'Имя ребёнка' : 'Имя участника'

  const handleEnroll = async () => {
    if (!childName.trim()) {
      setError(`Введите ${participantLabel.toLowerCase()}`)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const token = await getIdToken()
      if (!token) {
        setError('Войдите в аккаунт, чтобы записаться на программу')
        return
      }
      const res = await fetch(
        `${API_URL}/marketplace/cohorts/${cohort.orgId}/${cohort.id}/enroll`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            childId: `child_${Date.now()}`,
            childName: childName.trim(),
            parentPhone: phone.trim() || null,
          }),
        }
      )
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d?.error ?? d?.message ?? 'Не удалось записаться')
      }
      setDone(true)
    } catch (e: any) {
      setError(e?.message ?? 'Произошла ошибка')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative bg-white dark:bg-gray-900 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">
              Записаться в программу
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-1">
              {cohort.title}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          /* ── Success state ── */
          <div className="px-6 py-10 text-center">
            <div className="w-16 h-16 bg-primary-50 dark:bg-primary-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-primary-600" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
              Запись оформлена!
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
              Администратор свяжется с вами для подтверждения.
            </p>
            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold transition-colors"
            >
              Готово
            </button>
          </div>
        ) : (
          /* ── Form ── */
          <div className="px-6 py-5 space-y-4">
            {/* Program info */}
            <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 flex items-center justify-between">
              <div className="text-sm text-gray-500 dark:text-gray-400">Стоимость</div>
              <div className="text-sm font-semibold text-gray-900 dark:text-white">
                {cohort.price === 0
                  ? 'Бесплатно'
                  : `${cohort.price.toLocaleString('ru-RU')} ${cohort.currency} / мес.`}
              </div>
            </div>

            {/* Child name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                {participantLabel} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Baby className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  placeholder={isChildren ? 'Алтынай Бекова' : 'Имя участника'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-colors"
                />
              </div>
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Телефон для связи
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+996 700 000 000"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-colors"
                />
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Отмена
              </button>
              <button
                onClick={handleEnroll}
                disabled={saving}
                className="flex-1 py-3 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-sm font-semibold transition-all"
              >
                {saving ? 'Отправляем…' : 'Записаться'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
