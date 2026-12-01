'use client'

import { AlertTriangle } from 'lucide-react'
import { Modal, ModalBody } from '@/components/ui/Modal'

// ─── Confirm dialog ──────────────────────────────────────────────────────────

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}

export function ConfirmDialog({
  open,
  title,
  description,
  onConfirm,
  onCancel,
  danger,
}: ConfirmDialogProps) {
  if (!open) return null
  return (
    <Modal size="sm">
      <ModalBody pad="full">
        <div className="flex items-start gap-3 mb-4">
          <AlertTriangle
            className={`w-6 h-6 shrink-0 mt-0.5 ${danger ? 'text-red-500' : 'text-amber-500'}`}
          />
          <div>
            <p className="font-semibold text-gray-900 text-base">{title}</p>
            <p className="text-sm text-gray-500 mt-1">{description}</p>
          </div>
        </div>
        <div className="flex gap-2 justify-end mt-4">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Отмена
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-500 hover:bg-amber-600'}`}
          >
            Подтвердить
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
