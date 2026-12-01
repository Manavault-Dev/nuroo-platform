'use client'

import { Modal, ModalBody } from '@/components/ui/Modal'
import { SubmissionImagePreview } from './SubmissionCard'
import { X, Loader2, ThumbsUp, RotateCcw, FileText } from 'lucide-react'
import { labelClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import type { GroupsCtx } from './useGroupsPage'

export function GradeModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    feedbackInput,
    gradeTarget,
    gradeValue,
    handleSubmitGrade,
    setFeedbackInput,
    setGradeTarget,
    setGradeValue,
    setLightboxUrl,
    submittingGrade,
    t,
  } = ctx

  return (
    <>
      {/* ── Grade Modal ──────────────────────────────────────────────────── */}
      {gradeTarget && (
        <Modal
          onClose={() => {
            setGradeTarget(null)
            setFeedbackInput('')
          }}
          size="md"
          layer="z-[80]"
        >
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{t('gradeWork')}</h2>
                <p className="text-sm text-gray-500 mt-0.5">{gradeTarget.childName}</p>
              </div>
              <button
                onClick={() => setGradeTarget(null)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {gradeTarget.tasks.some((task) => task.submissionText || task.fileUrl) && (
              <div className="mb-5 p-4 bg-blue-50 border border-blue-100 rounded-xl space-y-3">
                <p className="text-xs font-semibold text-blue-600 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  {t('studentAnswer')}
                </p>
                {gradeTarget.tasks
                  .filter((task) => task.submissionText || task.fileUrl)
                  .map((task) => (
                    <div key={task.taskId}>
                      {gradeTarget.tasks.length > 1 && (
                        <p className="text-xs font-semibold text-blue-700 mb-1">{task.title}</p>
                      )}
                      {task.submissionText && (
                        <p className="text-sm text-blue-900 leading-relaxed">
                          {task.submissionText}
                        </p>
                      )}
                      {task.fileUrl && (
                        <SubmissionImagePreview
                          key={task.fileUrl}
                          fileUrl={task.fileUrl}
                          onViewFullSize={() => setLightboxUrl(task.fileUrl!)}
                          className="mt-2 max-h-60 rounded-lg border border-blue-200 bg-white"
                          showLabel={false}
                          labelPreviewUnavailable={t('previewUnavailable')}
                        />
                      )}
                    </div>
                  ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mb-5">
              <button
                onClick={() => setGradeValue('approved')}
                className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${gradeValue === 'approved' ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <ThumbsUp
                  className={`w-5 h-5 ${gradeValue === 'approved' ? 'text-green-600' : 'text-gray-400'}`}
                />
                <span
                  className={`text-sm font-semibold ${gradeValue === 'approved' ? 'text-green-700' : 'text-gray-600'}`}
                >
                  {t('approve')}
                </span>
                <span className="text-xs text-gray-400 text-center">{t('excellentWork')}</span>
              </button>
              <button
                onClick={() => setGradeValue('needs_revision')}
                className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${gradeValue === 'needs_revision' ? 'border-amber-500 bg-amber-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <RotateCcw
                  className={`w-5 h-5 ${gradeValue === 'needs_revision' ? 'text-amber-600' : 'text-gray-400'}`}
                />
                <span
                  className={`text-sm font-semibold ${gradeValue === 'needs_revision' ? 'text-amber-700' : 'text-gray-600'}`}
                >
                  {t('needsRevision')}
                </span>
                <span className="text-xs text-gray-400 text-center">{t('needsFix')}</span>
              </button>
            </div>

            <div className="mb-5">
              <label className={labelClass}>
                {t('feedbackLabel')}{' '}
                <span className="text-xs text-gray-400 font-normal">{t('feedbackOptional')}</span>
              </label>
              <textarea
                value={feedbackInput}
                onChange={(e) => setFeedbackInput(e.target.value)}
                rows={3}
                placeholder={t('feedbackPlaceholder')}
                className={textareaClass}
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setGradeTarget(null)
                  setFeedbackInput('')
                }}
                className={buttonClass('soft', true)}
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleSubmitGrade}
                disabled={submittingGrade}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white rounded-xl transition-colors disabled:opacity-50 ${gradeValue === 'approved' ? 'bg-green-600 hover:bg-green-700' : 'bg-amber-600 hover:bg-amber-700'}`}
              >
                {submittingGrade ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : gradeValue === 'approved' ? (
                  <ThumbsUp className="w-4 h-4" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                {gradeValue === 'approved' ? t('approve') : t('needsRevision')}
              </button>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
