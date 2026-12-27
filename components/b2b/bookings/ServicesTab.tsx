'use client'

import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { apiClient } from '@/lib/b2b/api'
import {
  Plus,
  Loader2,
  User,
  Scissors,
  Timer,
  Pencil,
  Trash2,
  ClipboardList,
  Video,
} from 'lucide-react'
import clsx from 'clsx'
import { inputClass, selectClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { Service, TeamMember } from '@/components/b2b/bookings/bookingTypes'
import { memberDisplayName } from '@/components/b2b/bookings/bookingFormat'

function ToggleRow({
  on,
  onToggle,
  title,
  hint,
}: {
  on: boolean
  onToggle: () => void
  title: string
  hint: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className={clsx(
        'w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-colors',
        on ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 bg-gray-50 hover:border-gray-300'
      )}
    >
      <div
        className={clsx(
          'w-10 h-6 rounded-full relative flex-shrink-0 transition-colors',
          on ? 'bg-indigo-600' : 'bg-gray-300'
        )}
      >
        <span
          className={clsx(
            'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all',
            on ? 'left-4' : 'left-0.5'
          )}
        />
      </div>
      <div>
        <p className={clsx('text-sm font-semibold', on ? 'text-indigo-700' : 'text-gray-600')}>
          {title}
        </p>
        <p className="text-xs text-gray-400 mt-0.5">{hint}</p>
      </div>
    </button>
  )
}

// ── Services tab ──────────────────────────────────────────────────────────────

export function ServicesTab({
  orgId,
  isAdmin,
  specialistId,
}: {
  orgId: string
  isAdmin: boolean
  specialistId?: string
}) {
  const t = useTranslations('b2b.pages.bookings')
  const [services, setServices] = useState<Service[]>([])
  const [team, setTeam] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    durationMinutes: 60,
    price: 0,
    currency: 'KGS',
    specialistId: specialistId ?? '',
    requireIntake: false,
    isOnline: false,
  })
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!isAdmin) {
      setTeam([])
      return
    }
    await apiClient.getTeam(orgId).then(setTeam)
  }, [orgId, isAdmin])

  const loadServices = useCallback(async () => {
    try {
      const res = await apiClient.getOrgServices(orgId)
      const all = (res.services ?? []) as Service[]
      setServices(isAdmin ? all : all.filter((s) => s.specialistId === specialistId))
    } catch {
      setServices([])
    }
  }, [orgId, isAdmin, specialistId])

  useEffect(() => {
    Promise.all([load(), loadServices()]).finally(() => setLoading(false))
  }, [load, loadServices])

  const resetForm = () => {
    setForm({
      name: '',
      description: '',
      durationMinutes: 60,
      price: 0,
      currency: 'KGS',
      specialistId: isAdmin ? (team[0]?.uid ?? '') : (specialistId ?? ''),
      requireIntake: false,
      isOnline: false,
    })
    setEditingId(null)
    setError('')
  }

  const openCreate = () => {
    resetForm()
    setShowForm(true)
  }

  const openEdit = (s: Service) => {
    setForm({
      name: s.name,
      description: s.description ?? '',
      durationMinutes: s.durationMinutes,
      price: s.price,
      currency: s.currency,
      specialistId: s.specialistId,
      requireIntake: !!s.intakeFormId,
      isOnline: !!s.isOnline,
    })
    setEditingId(s.id)
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) {
      setError(t('errorServiceNameRequired'))
      return
    }
    if (!form.specialistId) {
      setError(t('errorSpecialistRequired'))
      return
    }
    setSaving(true)
    try {
      // If intake is required, ensure the default template exists and get its ID
      let intakeFormId: string | null = null
      if (form.requireIntake) {
        const tmplRes = await apiClient.ensureDefaultIntakeTemplate(orgId)
        intakeFormId = tmplRes.form?.id ?? null
      }

      const payload = {
        name: form.name,
        description: form.description || null,
        durationMinutes: form.durationMinutes,
        price: form.price,
        currency: form.currency,
        specialistId: form.specialistId,
        intakeFormId,
        isOnline: form.isOnline,
      }

      if (editingId) {
        await apiClient.updateOrgService(orgId, editingId, payload)
      } else {
        await apiClient.createOrgService(orgId, payload)
      }
      await loadServices()
      setShowForm(false)
      resetForm()
    } catch (e: any) {
      setError(e?.payload?.error ?? t('errorSaveService'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('confirmDeleteService'))) return
    try {
      await apiClient.deleteOrgService(orgId, id)
      setServices((prev) => prev.filter((s) => s.id !== id))
    } catch {
      setError(t('errorDeleteService'))
    }
  }

  const specialistName = (uid: string) => {
    const m = team.find((member) => member.uid === uid)
    return m ? memberDisplayName(m.name, t('unnamedSpecialist')) : uid
  }

  if (loading)
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {services.length === 0
            ? t('servicesHint')
            : t('serviceCount', { count: services.length })}
        </p>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> {t('addService')}
        </button>
      </div>

      {/* Form modal */}
      {showForm && (
        <Modal>
          <ModalBody pad="full">
            <h3 className="text-lg font-bold text-gray-900">
              {editingId ? t('editService') : t('newService')}
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                  {t('serviceNameLabel')}
                </label>
                <input
                  className={inputClass}
                  placeholder={t('serviceNamePlaceholder')}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>

              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                    {t('specialistLabel')}
                  </label>
                  <select
                    className={selectClass}
                    value={form.specialistId}
                    onChange={(e) => setForm((f) => ({ ...f, specialistId: e.target.value }))}
                  >
                    <option value="">{t('specialistPlaceholder')}</option>
                    {team.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {memberDisplayName(m.name, t('unnamedSpecialist'))}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                    {t('durationLabel')}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    className={inputClass}
                    value={form.durationMinutes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                    {t('priceLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    className={inputClass}
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 mb-1.5">
                  {t('descriptionLabel')}
                </label>
                <textarea
                  rows={2}
                  className={textareaClass}
                  placeholder={t('descriptionPlaceholder')}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>

              <ToggleRow
                on={form.isOnline}
                onToggle={() => setForm((f) => ({ ...f, isOnline: !f.isOnline }))}
                title={t('onlineToggleTitle')}
                hint={t('onlineToggleDescription')}
              />

              <ToggleRow
                on={form.requireIntake}
                onToggle={() => setForm((f) => ({ ...f, requireIntake: !f.requireIntake }))}
                title={t('intakeToggleTitle')}
                hint={t('intakeToggleDescription')}
              />

              {error && <p className="text-sm text-red-500">{error}</p>}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className={buttonClass('secondary', true)}
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {t('save')}
              </button>
            </div>
          </ModalBody>
        </Modal>
      )}

      {/* Services list */}
      {services.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed border-gray-200 rounded-2xl">
          <Scissors className="w-12 h-12 mx-auto mb-3 text-gray-200" />
          <p className="font-semibold text-gray-400">{t('emptyServicesTitle')}</p>
          <p className="text-sm text-gray-300 mt-1">{t('emptyServicesDescription')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="bg-white border border-gray-200 rounded-2xl px-5 py-4 flex items-center gap-4"
            >
              <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center flex-shrink-0">
                <Scissors className="w-5 h-5 text-primary-600" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-gray-900 text-sm">{svc.name}</p>
                  {svc.isOnline && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                      <Video className="w-3 h-3" /> {t('onlineBadge')}
                    </span>
                  )}
                  {svc.intakeFormId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-600">
                      <ClipboardList className="w-3 h-3" /> {t('intakeBadge')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <Timer className="w-3 h-3" />{' '}
                    {t('minutesShort', { count: svc.durationMinutes })}
                  </span>
                  <span className="text-xs font-semibold text-primary-600">
                    {svc.price === 0 ? t('free') : `${svc.price} ${svc.currency}`}
                  </span>
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <User className="w-3 h-3" /> {specialistName(svc.specialistId)}
                  </span>
                </div>
              </div>
              <div className="flex gap-1 flex-shrink-0">
                <button
                  onClick={() => openEdit(svc)}
                  className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleDelete(svc.id)}
                  className="p-2 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
