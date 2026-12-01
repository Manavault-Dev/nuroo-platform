import type { ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'

interface ConfirmModalProps {
  title: string
  subtitle?: string
  description: ReactNode
  confirmLabel: string
  cancelLabel: string
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  title,
  subtitle,
  description,
  confirmLabel,
  cancelLabel,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal layer="z-[115]" size="sm" labelledBy="confirm-title">
      <ModalHeader
        title={title}
        titleId="confirm-title"
        subtitle={subtitle}
        icon={Trash2}
        tone="rose"
      />
      <ModalBody>
        <div className="text-sm text-gray-600">{description}</div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" block onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant="danger" block onClick={onConfirm} loading={loading}>
          {!loading && <Trash2 className="h-4 w-4" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
