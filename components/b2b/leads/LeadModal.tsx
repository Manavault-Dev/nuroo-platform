'use client'

import { useState } from 'react'
import { type Branch, type Lead, type LeadStatus } from '@/lib/b2b/api'
import { Phone, Mail, X, Save, Loader2, Trash2 } from 'lucide-react'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { LeadsT, STATUS_COLUMN_IDS } from '@/components/b2b/leads/leadsModel'

export function LeadModal({
  lead,
  branches,
  onSave,
  onDelete,
  onClose,
  t,
}: {
  lead: Lead
  branches: Branch[]
  onSave: (
    leadId: string,
    data: { status: LeadStatus; branchId: string | null; notes: string | null }
  ) => Promise<void>
  onDelete: (leadId: string) => Promise<void>
  onClose: () => void
  t: LeadsT
}) {
  const [status, setStatus] = useState<LeadStatus>(lead.status)
  const [branchId, setBranchId] = useState(lead.branchId ?? '')
  const [notes, setNotes] = useState(lead.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(lead.id, { status, branchId: branchId || null, notes: notes.trim() || null })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await onDelete(lead.id)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal>
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">{lead.parentName}</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-xl">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div className="space-y-1.5 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-gray-400" />
              <a href={`tel:${lead.phone}`} className="hover:text-primary-600">
                {lead.phone}
              </a>
            </div>
            {lead.email && (
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-gray-400" />
                <a href={`mailto:${lead.email}`} className="hover:text-primary-600">
                  {lead.email}
                </a>
              </div>
            )}
            {lead.childName && (
              <p>
                {t('childPrefix')}: {lead.childName}
              </p>
            )}
            {lead.programInterest && (
              <p>
                {t('interestedPrefix')}: {lead.programInterest}
              </p>
            )}
            {lead.message && <p className="italic text-gray-500">«{lead.message}»</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('modal.statusLabel')}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LeadStatus)}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
            >
              {STATUS_COLUMN_IDS.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(`statuses.${c.id}`)}
                </option>
              ))}
            </select>
          </div>

          {branches.length > 1 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('modal.branchLabel')}
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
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
              {t('modal.notesLabel')}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
            />
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-gray-100">
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="px-4 py-2 border border-red-200 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50 disabled:opacity-60 transition-colors"
          >
            {deleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {t('modal.cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 text-sm font-medium hover:bg-primary-700 disabled:opacity-60 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {t('modal.save')}
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
