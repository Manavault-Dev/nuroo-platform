'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Eye, EyeOff, Settings, ShieldCheck } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { InvoiceHistoryModal } from '@/components/b2b/InvoiceHistoryModal'
import { ReconciliationCard } from '@/components/b2b/ReconciliationCard'
import { ReminderSwitch } from '@/components/b2b/ReminderSwitch'
import { apiClient } from '@/lib/b2b/api'

interface Props {
  orgId: string
  onClose: () => void
}

/**
 * The few things set once and left alone: the online payment provider (Finik), the automatic
 * reminders to parents, and the check of our records against the provider. Nothing a person
 * does every day lives here.
 */
export function PaymentSettingsModal({ orgId, onClose }: Props) {
  const t = useTranslations('b2b.pages.finance')
  const uid = useId()
  const [finik, setFinik] = useState<{ enabled: boolean; merchantId?: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [merchantId, setMerchantId] = useState('')
  const [reveal, setReveal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [historyFor, setHistoryFor] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await apiClient.getPaymentProviders(orgId)
      const f = res.providers?.finik
      setFinik({ enabled: f?.enabled === true, merchantId: f?.merchantId })
    } catch {
      setFinik({ enabled: false })
    }
  }, [orgId])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!merchantId.trim()) return
    setSaving(true)
    setFailed(false)
    try {
      await apiClient.configureFinik(orgId, { merchantId: merchantId.trim() })
      await load()
      setEditing(false)
      setMerchantId('')
      setReveal(false)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onClose={onClose} size="lg" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('board.settings.title')}
        titleId={`${uid}-title`}
        subtitle={t('board.settings.hint')}
        icon={Settings}
        tone="violet"
        onClose={onClose}
        closeLabel={t('close')}
      />
      <ModalBody>
        <div className="space-y-6">
          <ReminderSwitch orgId={orgId} />

          <section>
            <h3 className="mb-2 text-sm font-bold text-gray-900">{t('board.settings.finik')}</h3>
            {finik === null ? (
              <Spinner size="sm" />
            ) : (
              <div
                className={`rounded-2xl border p-4 ${
                  finik.enabled
                    ? 'border-emerald-200 bg-emerald-50'
                    : 'border-amber-200 bg-amber-50'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <ShieldCheck
                    className={`h-5 w-5 shrink-0 ${finik.enabled ? 'text-emerald-600' : 'text-amber-600'}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900">
                      {finik.enabled ? t('finikConnected') : t('finikNotConfigured')}
                    </p>
                    <p className="text-xs text-gray-600">
                      {finik.enabled && finik.merchantId
                        ? `ID: ${'•'.repeat(Math.max(0, finik.merchantId.length - 4))}${finik.merchantId.slice(-4)}`
                        : t('finikNotConfiguredHint')}
                    </p>
                  </div>
                  {!editing && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className={buttonClass('secondary')}
                    >
                      {finik.enabled ? t('editFinik') : t('configureFinik')}
                    </button>
                  )}
                </div>

                {editing && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-gray-600">{t('finikSecurityNotice')}</p>
                    <Field
                      label={finik.enabled ? t('finikNewId') : 'Merchant ID'}
                      htmlFor={`${uid}-merchant`}
                      hint={t('finikMerchantIdHint')}
                    >
                      <div className="relative">
                        <input
                          id={`${uid}-merchant`}
                          type={reveal ? 'text' : 'password'}
                          value={merchantId}
                          onChange={(e) => setMerchantId(e.target.value)}
                          placeholder={t('finikMerchantIdPlaceholder')}
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 pr-11 font-mono text-sm tracking-widest outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-400"
                        />
                        <button
                          type="button"
                          onClick={() => setReveal((v) => !v)}
                          aria-label={reveal ? 'hide' : 'show'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          {reveal ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </Field>
                    {failed && <p className="text-sm text-red-700">{t('board.settings.failed')}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(false)
                          setMerchantId('')
                          setReveal(false)
                        }}
                        className={buttonClass('secondary')}
                      >
                        {t('close')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void save()}
                        disabled={saving || !merchantId.trim()}
                        className={buttonClass('primary')}
                      >
                        {saving && <Spinner size="sm" className="!text-white" />}
                        {finik.enabled ? t('finikUpdate') : t('finikConnect')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {finik?.enabled && <ReconciliationCard orgId={orgId} onOpenInvoice={setHistoryFor} />}
        </div>
      </ModalBody>
      <ModalFooter>
        <button type="button" onClick={onClose} className={buttonClass('secondary', true)}>
          {t('close')}
        </button>
      </ModalFooter>

      {historyFor && (
        <InvoiceHistoryModal
          orgId={orgId}
          invoiceId={historyFor}
          onClose={() => setHistoryFor(null)}
        />
      )}
    </Modal>
  )
}
