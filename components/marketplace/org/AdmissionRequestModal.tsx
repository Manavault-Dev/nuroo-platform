'use client'

import { useState } from 'react'
import { CheckCircle2, X, Send, Loader2 } from 'lucide-react'
import { themedInputClass } from '@/components/ui/Field'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { apiFetch, type Branch } from '@/components/marketplace/org/orgPageModel'
import { soleBranchId } from '@/lib/b2b/branches'

// ---------- admission request ("leave a request") form ----------

export function AdmissionRequestModal({
  orgId,
  branch,
  branches,
  onClose,
}: {
  orgId: string
  branch: Branch | null
  branches: Branch[]
  onClose: () => void
}) {
  const [form, setForm] = useState({
    branchId: branch?.id ?? soleBranchId(branches),
    parentName: '',
    phone: '',
    email: '',
    childName: '',
    childAge: '',
    programInterest: '',
    message: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set =
    (key: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((p) => ({ ...p, [key]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.parentName.trim() || !form.phone.trim()) {
      setError('Укажите имя и телефон')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await apiFetch(`/marketplace/orgs/${orgId}/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: form.branchId || undefined,
          parentName: form.parentName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          childName: form.childName.trim() || undefined,
          childAge: form.childAge.trim() || undefined,
          programInterest: form.programInterest.trim() || undefined,
          message: form.message.trim() || undefined,
        }),
      })
      setSubmitted(true)
    } catch {
      setError('Не удалось отправить заявку. Попробуйте ещё раз.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal>
      <ModalBody pad="full">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800">
          <h3 className="font-semibold text-gray-900 dark:text-white">
            {branch ? `Заявка · ${branch.name}` : 'Оставить заявку'}
          </h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto mb-4" />
            <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              Заявка отправлена!
            </h4>
            <p className="text-gray-500 text-sm mb-6">Мы свяжемся с вами в ближайшее время.</p>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-md shadow-primary-600/20 text-sm font-semibold transition-colors"
            >
              Закрыть
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {branches.length > 1 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Филиал
                </label>
                <select
                  value={form.branchId}
                  onChange={set('branchId')}
                  className={themedInputClass}
                >
                  <option value="">Любой / не важно</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Ваше имя *
              </label>
              <input
                value={form.parentName}
                onChange={set('parentName')}
                required
                className={themedInputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Телефон *
              </label>
              <input
                value={form.phone}
                onChange={set('phone')}
                required
                placeholder="+996 XXX XXX XXX"
                className={themedInputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Ребёнок
                </label>
                <input
                  value={form.childName}
                  onChange={set('childName')}
                  className={themedInputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Возраст
                </label>
                <input
                  value={form.childAge}
                  onChange={set('childAge')}
                  placeholder="5 лет"
                  className={themedInputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Интересующая программа
              </label>
              <input
                value={form.programInterest}
                onChange={set('programInterest')}
                className={themedInputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Комментарий
              </label>
              <textarea
                value={form.message}
                onChange={set('message')}
                rows={3}
                className={`${themedInputClass} resize-none`}
              />
            </div>

            {error && (
              <p className="text-red-500 text-sm bg-red-50 dark:bg-red-900/20 rounded-2xl px-4 py-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-md shadow-primary-600/20 text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Отправить заявку
            </button>
          </form>
        )}
      </ModalBody>
    </Modal>
  )
}
