'use client'

import { useState } from 'react'
import { type Branch } from '@/lib/b2b/api'
import { X, Save, Loader2 } from 'lucide-react'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { LeadsT } from '@/components/b2b/leads/leadsModel'
import { soleBranchId } from '@/lib/b2b/branches'

export function NewLeadModal({
  branches,
  onSave,
  onClose,
  t,
}: {
  branches: Branch[]
  onSave: (data: {
    branchId?: string
    parentName: string
    phone: string
    email?: string
    childName?: string
    programInterest?: string
    notes?: string
  }) => Promise<void>
  onClose: () => void
  t: LeadsT
}) {
  const [form, setForm] = useState({
    branchId: soleBranchId(branches),
    parentName: '',
    phone: '',
    email: '',
    childName: '',
    programInterest: '',
    notes: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set =
    (key: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((p) => ({ ...p, [key]: e.target.value }))

  const handleSave = async () => {
    if (!form.parentName.trim() || !form.phone.trim()) {
      setError(t('newLead.errorRequired'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave({
        branchId: form.branchId || undefined,
        parentName: form.parentName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        childName: form.childName.trim() || undefined,
        programInterest: form.programInterest.trim() || undefined,
        notes: form.notes.trim() || undefined,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('newLead.errorCreateFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal>
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">{t('newLead.title')}</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-xl">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.parentNameLabel')}
            </label>
            <input
              value={form.parentName}
              onChange={set('parentName')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.phoneLabel')}
            </label>
            <input
              value={form.phone}
              onChange={set('phone')}
              placeholder={t('newLead.phonePlaceholder')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.emailLabel')}
            </label>
            <input
              value={form.email}
              onChange={set('email')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.childLabel')}
            </label>
            <input
              value={form.childName}
              onChange={set('childName')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          {branches.length > 1 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('newLead.branchLabel')}
              </label>
              <select
                value={form.branchId}
                onChange={set('branchId')}
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              >
                <option value="">{t('noBranch')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.programInterestLabel')}
            </label>
            <input
              value={form.programInterest}
              onChange={set('programInterest')}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('newLead.notesLabel')}
            </label>
            <textarea
              value={form.notes}
              onChange={set('notes')}
              rows={3}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
            />
          </div>
          {error && <p className="text-red-500 text-sm bg-red-50 rounded-xl px-3 py-2">{error}</p>}
        </div>
        <div className="flex gap-3 p-5 border-t border-gray-100">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {t('newLead.cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-medium hover:bg-primary-700 disabled:opacity-60 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {t('newLead.create')}
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
