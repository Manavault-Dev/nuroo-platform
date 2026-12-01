'use client'

import { useTranslations } from 'next-intl'
import { type ChildTask } from '@/lib/b2b/api'
import { CheckCircle, Clock, ExternalLink } from 'lucide-react'

export function TaskRow({
  task,
  formatShortDate,
  t,
  onGrade,
}: {
  task: ChildTask
  formatShortDate: (d: string) => string
  t: ReturnType<typeof useTranslations>
  onGrade: () => void
}) {
  const done = task.status === 'completed'
  const hasSubmission = task.submissionStatus === 'submitted' || task.submissionStatus === 'graded'
  const badge =
    task.grade === 'approved'
      ? { text: t('approve'), cls: 'bg-green-100 text-green-700' }
      : task.grade === 'needs_revision'
        ? { text: t('needsRevision'), cls: 'bg-amber-100 text-amber-700' }
        : {
            text: done ? t('statusCompleted') : t('statusPending'),
            cls: done ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500',
          }

  return (
    <div
      className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
        done ? 'bg-green-50/50 border-green-100' : 'bg-white border-gray-100 shadow-sm'
      }`}
    >
      {done ? (
        <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
      ) : (
        <Clock className="w-4 h-4 text-gray-300  mt-0.5 flex-shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <p
          className={`text-sm font-medium ${done ? 'text-gray-500 line-through' : 'text-gray-900'}`}
        >
          {task.title}
        </p>
        {task.description && <p className="text-xs text-gray-500 mt-0.5">{task.description}</p>}
        {task.submissionText && (
          <p className="text-xs text-gray-600 mt-1.5 italic pl-2 border-l-2 border-gray-200">
            "{task.submissionText}"
          </p>
        )}
        {task.fileUrl && (
          <a
            href={task.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 mt-1"
          >
            <ExternalLink className="w-3 h-3" /> {t('viewAttachment')}
          </a>
        )}
        {(task.completedAt || task.submittedAt) && (
          <p className="text-xs text-gray-400 mt-1">
            {task.submittedAt
              ? t('submittedOn', { date: formatShortDate(task.submittedAt) })
              : t('completedOn', { date: formatShortDate(task.completedAt!) })}
          </p>
        )}
        {task.feedback && (
          <div
            className={`mt-2 rounded-lg p-2.5 text-xs leading-relaxed border ${
              task.grade === 'approved'
                ? 'bg-green-50 border-green-100 text-green-800'
                : 'bg-amber-50 border-amber-100 text-amber-800'
            }`}
          >
            <span className="font-semibold">{t('feedbackTitle')} </span>
            {task.feedback}
          </div>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${badge.cls}`}>
          {badge.text}
        </span>
        {hasSubmission && (
          <button
            onClick={onGrade}
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors ${
              task.grade
                ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                : 'bg-primary-50 text-primary-700 hover:bg-primary-100'
            }`}
          >
            {task.grade ? t('change') : t('check')}
          </button>
        )}
      </div>
    </div>
  )
}
