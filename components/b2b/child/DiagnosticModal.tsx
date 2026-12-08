'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, ClipboardCheck } from 'lucide-react'
import { Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import {
  apiClient,
  type Diagnostic,
  type DiagnosticDomain,
  type DiagnosticInput,
} from '@/lib/b2b/api'
import { DIAGNOSTIC_DOMAINS } from '@/lib/b2b/childProfile'

interface Props {
  orgId: string
  childId: string
  /** the diagnostic being changed; leave out for a new one */
  diagnostic?: Diagnostic
  /** the specialist field to start from, taken from the programme */
  suggestions: string[]
  today: string
  onClose: () => void
  onDone: () => void
}

const SCORES = [1, 2, 3, 4, 5]

/** A diagnostic: the specialist's field, the day, scores 1–5 by area, a conclusion, advice. */
export function DiagnosticModal({
  orgId,
  childId,
  diagnostic,
  suggestions,
  today,
  onClose,
  onDone,
}: Props) {
  const t = useTranslations('b2b.pages.childProfile')
  const td = useTranslations('b2b.pages.childProfile.development.diagnostics')
  const uid = useId()
  const [area, setArea] = useState(diagnostic?.area ?? '')
  const [date, setDate] = useState(diagnostic?.date ?? today)
  const [scores, setScores] = useState<Partial<Record<DiagnosticDomain, number>>>(
    diagnostic?.scores ?? {}
  )
  const [conclusion, setConclusion] = useState(diagnostic?.conclusion ?? '')
  const [recommendations, setRecommendations] = useState(diagnostic?.recommendations ?? '')
  const [visible, setVisible] = useState(diagnostic?.visibleToParent ?? false)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const pick = (domain: DiagnosticDomain, value: number) =>
    setScores((s) => {
      const next = { ...s }
      // tapping the chosen score again takes it back
      if (next[domain] === value) delete next[domain]
      else next[domain] = value
      return next
    })

  const save = async () => {
    setFailure(null)
    if (!area.trim() || !date) return setFailure(td('failed'))
    if (Object.keys(scores).length === 0 && !conclusion.trim()) return setFailure(td('needContent'))
    const input: DiagnosticInput = {
      date,
      area: area.trim(),
      scores,
      conclusion: conclusion.trim() || null,
      recommendations: recommendations.trim() || null,
      visibleToParent: visible,
    }
    setSaving(true)
    try {
      if (diagnostic) await apiClient.updateChildDiagnostic(orgId, childId, diagnostic.id, input)
      else await apiClient.addChildDiagnostic(orgId, childId, input)
      onDone()
      onClose()
    } catch {
      setFailure(td('failed'))
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="lg" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={diagnostic ? td('edit') : td('add')}
        titleId={`${uid}-title`}
        icon={ClipboardCheck}
        tone="violet"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={td('area')} htmlFor={`${uid}-area`} required>
              <Input
                id={`${uid}-area`}
                list={`${uid}-areas`}
                value={area}
                maxLength={60}
                onChange={(e) => setArea(e.target.value)}
                placeholder={td('areaPlaceholder')}
              />
              <datalist id={`${uid}-areas`}>
                {suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            <Field label={td('date')} htmlFor={`${uid}-date`} required>
              <Input
                id={`${uid}-date`}
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold text-gray-800">{td('scores')}</legend>
            <p className="mb-2 text-xs text-gray-500">{td('scoreHint')}</p>
            <ul className="space-y-2">
              {DIAGNOSTIC_DOMAINS.map((domain) => (
                <li key={domain} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-[9rem] flex-1 text-sm text-gray-700">
                    {td(`domains.${domain}`)}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={td(`domains.${domain}`)}
                    className="flex gap-1.5"
                  >
                    {SCORES.map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={scores[domain] === n}
                        onClick={() => pick(domain, n)}
                        className={`h-10 w-10 rounded-xl border text-sm font-bold transition-colors ${
                          scores[domain] === n
                            ? 'border-violet-500 bg-violet-600 text-white'
                            : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>

          <Field label={td('conclusion')} htmlFor={`${uid}-conclusion`}>
            <Textarea
              id={`${uid}-conclusion`}
              rows={3}
              maxLength={4000}
              value={conclusion}
              onChange={(e) => setConclusion(e.target.value)}
            />
          </Field>
          <Field label={td('recommendations')} htmlFor={`${uid}-recommendations`}>
            <Textarea
              id={`${uid}-recommendations`}
              rows={3}
              maxLength={4000}
              value={recommendations}
              onChange={(e) => setRecommendations(e.target.value)}
            />
          </Field>

          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-gray-300 text-primary-600"
            />
            <span>
              {td('visibleToParent')}
              <span className="block text-xs text-gray-400">{td('visibleHint')}</span>
            </span>
          </label>

          {failure && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{failure}</span>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className={buttonClass('secondary', true)}
        >
          {t('cancel')}
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
