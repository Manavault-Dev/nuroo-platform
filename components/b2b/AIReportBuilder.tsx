'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { X, Sparkles, Loader2, Send, Edit3, ChevronLeft, CheckSquare, Square } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { Lang, SpecialistType, Step } from '@/components/b2b/report-builder/reportBuilderTypes'
import { SECTION_LABELS } from '@/components/b2b/report-builder/reportSectionLabels'
import { TEMPLATES } from '@/components/b2b/report-builder/reportTemplates'
import { monthAgoStr, todayStr, weekAgoStr } from '@/components/b2b/report-builder/reportDates'

interface Props {
  orgId: string
  childId: string
  childName: string
  childAge?: number
  locale: Lang
  onClose: () => void
  onSent: () => void
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AIReportBuilder({
  orgId,
  childId,
  childName,
  childAge,
  locale,
  onClose,
  onSent,
}: Props) {
  const t = useTranslations('b2b.pages.aiReport')
  const lang = locale

  const [step, setStep] = useState<Step>('form')
  const [specialistType, setSpecialistType] = useState<SpecialistType>('speech_therapist')
  const [periodPreset, setPeriodPreset] = useState<'weekly' | 'monthly' | 'custom'>('weekly')
  const [periodStart, setPeriodStart] = useState(weekAgoStr)
  const [periodEnd, setPeriodEnd] = useState(todayStr)
  const [selected, setSelected] = useState<Record<string, string[]>>({})
  const [notes, setNotes] = useState('')
  const [generating, setGenerating] = useState(false)
  const [generatedText, setGeneratedText] = useState('')
  const [editedText, setEditedText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const template = TEMPLATES[specialistType][lang] ?? TEMPLATES[specialistType].ru

  function toggleOption(sectionId: string, option: string) {
    setSelected((prev) => {
      const current = prev[sectionId] || []
      const exists = current.includes(option)
      return {
        ...prev,
        [sectionId]: exists ? current.filter((o) => o !== option) : [...current, option],
      }
    })
  }

  function handlePeriodPreset(preset: 'weekly' | 'monthly' | 'custom') {
    setPeriodPreset(preset)
    if (preset === 'weekly') {
      setPeriodStart(weekAgoStr())
      setPeriodEnd(todayStr())
    } else if (preset === 'monthly') {
      setPeriodStart(monthAgoStr())
      setPeriodEnd(todayStr())
    }
  }

  const totalSelected = Object.values(selected).flat().length

  async function handleGenerate() {
    if (totalSelected === 0) {
      setError(t('errorSelectOne'))
      return
    }
    setError('')
    setGenerating(true)
    try {
      const res = await apiClient.generateAIReport({
        orgId,
        childId,
        periodStart,
        periodEnd,
        specialistType,
        language: lang,
        selectedMetrics: selected,
        additionalNotes: notes || undefined,
        childName,
        childAge,
      })
      setGeneratedText(res.text)
      setEditedText(res.text)
      setStep('preview')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('errorGenerate'))
    } finally {
      setGenerating(false)
    }
  }

  async function handleSend() {
    setSending(true)
    setError('')
    try {
      await apiClient.saveAIReport({
        orgId,
        childId,
        periodStart,
        periodEnd,
        specialistType,
        language: lang,
        selectedMetrics: selected,
        additionalNotes: notes || undefined,
        aiGeneratedText: generatedText,
        finalText: editedText,
        status: 'sent',
      })
      onSent()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('errorSend'))
      setSending(false)
    }
  }

  async function handleSaveDraft() {
    try {
      await apiClient.saveAIReport({
        orgId,
        childId,
        periodStart,
        periodEnd,
        specialistType,
        language: lang,
        selectedMetrics: selected,
        additionalNotes: notes || undefined,
        aiGeneratedText: generatedText,
        finalText: editedText,
        status: 'draft',
      })
      onClose()
    } catch {
      // silently ignore draft save failure
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 shrink-0">
          {step === 'preview' && (
            <button
              onClick={() => setStep('form')}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-2 flex-1">
            <Sparkles className="w-5 h-5 text-primary-500" />
            <div>
              <p className="text-sm font-semibold text-gray-900">
                {step === 'form' ? t('titleForm') : t('titlePreview')}
              </p>
              <p className="text-xs text-gray-400">{childName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {step === 'form' ? (
            <div className="px-6 py-5 space-y-6">
              {/* Period */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                  {t('period')}
                </p>
                <div className="flex gap-2 mb-3">
                  {(['weekly', 'monthly', 'custom'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => handlePeriodPreset(p)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        periodPreset === p
                          ? 'bg-primary-500 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {t(`period_${p}`)}
                    </button>
                  ))}
                </div>
                {periodPreset === 'custom' && (
                  <div className="flex gap-3">
                    <div className="flex-1">
                      <label className="text-xs text-gray-500 mb-1 block">{t('from')}</label>
                      <input
                        type="date"
                        value={periodStart}
                        onChange={(e) => setPeriodStart(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs text-gray-500 mb-1 block">{t('to')}</label>
                      <input
                        type="date"
                        value={periodEnd}
                        onChange={(e) => setPeriodEnd(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300"
                      />
                    </div>
                  </div>
                )}
                {periodPreset !== 'custom' && (
                  <p className="text-xs text-gray-400">
                    {periodStart} — {periodEnd}
                  </p>
                )}
              </div>

              {/* Specialist type */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                  {t('specialistType')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['speech_therapist', t('speechTherapist')],
                      ['psychologist', t('psychologist')],
                      ['aba_specialist', t('abaSpecialist')],
                      ['defectologist', t('defectologist')],
                      ['ot_specialist', t('otSpecialist')],
                    ] as [SpecialistType, string][]
                  ).map(([type, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setSpecialistType(type)
                        setSelected({})
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        specialistType === type
                          ? 'bg-primary-50 border border-primary-200 text-primary-700'
                          : 'bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {specialistType === type && (
                        <span className="w-2 h-2 rounded-full bg-primary-500 shrink-0" />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sections */}
              <div className="space-y-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {t('assessment')}
                </p>
                {template.map((section) => (
                  <div key={section.id}>
                    <p className="text-sm font-semibold text-gray-800 mb-2">
                      {SECTION_LABELS[section.id]?.[lang] ?? section.id}
                    </p>
                    <div className="space-y-1.5">
                      {section.options.map((opt) => {
                        const isSelected = (selected[section.id] || []).includes(opt)
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleOption(section.id, opt)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition-all ${
                              isSelected
                                ? 'bg-primary-50 border border-primary-200 text-primary-800'
                                : 'bg-gray-50 border border-gray-100 text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-primary-500 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-300 shrink-0" />
                            )}
                            {opt}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Additional notes */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  {t('additionalNotes')}
                </p>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('notesPlaceholder')}
                  className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary-300 placeholder:text-gray-400"
                />
              </div>

              {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
          ) : (
            <div className="px-6 py-5 space-y-4">
              <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl">
                <Edit3 className="w-4 h-4 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-700">{t('previewNote')}</p>
              </div>
              <textarea
                rows={14}
                value={editedText}
                onChange={(e) => setEditedText(e.target.value)}
                className="w-full px-4 py-3 text-sm border border-gray-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary-300 leading-relaxed"
              />
              {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center gap-3 shrink-0">
          {step === 'form' ? (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-500 rounded-xl hover:bg-primary-600 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('generating')}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {t('generate')}
                    {totalSelected > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 bg-white/20 rounded text-xs">
                        {totalSelected}
                      </span>
                    )}
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleSaveDraft}
                disabled={sending}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors disabled:opacity-60"
              >
                {t('saveDraft')}
              </button>
              <button
                onClick={handleSend}
                disabled={sending || !editedText.trim()}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-500 rounded-xl hover:bg-primary-600 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('sending')}
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {t('sendToParent')}
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
