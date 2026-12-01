import { useState } from 'react'
import { ChevronDown, ChevronUp, FileText, Expand, ImageIcon } from 'lucide-react'
import type { Submission, TimeT } from './types'
import { initials, relativeTime } from './utils'
import { StatusBadge } from './GroupCard'
import { getMediaTypeFromUrl, proxyUrl } from './submissionMedia'

export function SubmissionImagePreview({
  fileUrl,
  onViewFullSize,
  className = '',
  showLabel = true,
  labelViewFullSize = '',
  labelPreviewUnavailable = '',
}: {
  fileUrl: string
  onViewFullSize: () => void
  className?: string
  showLabel?: boolean
  labelViewFullSize?: string
  labelPreviewUnavailable?: string
}) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [tryDirect, setTryDirect] = useState(false)
  const mediaType = getMediaTypeFromUrl(fileUrl)
  const src = tryDirect ? fileUrl : proxyUrl(fileUrl)

  const handleImageError = () => {
    if (!tryDirect) {
      setTryDirect(true)
      setLoaded(false)
    } else {
      setFailed(true)
    }
  }

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 py-8 rounded-xl bg-gray-50 border border-dashed border-gray-200 ${className}`}
      >
        <ImageIcon className="w-8 h-8 text-gray-300" />
        <span className="text-sm text-gray-400">{labelPreviewUnavailable}</span>
      </div>
    )
  }

  if (mediaType === 'video') {
    return (
      <div className={`w-full overflow-hidden rounded-xl bg-black ${className}`}>
        <video
          src={src}
          controls
          playsInline
          controlsList="nodownload"
          className="w-full max-h-72"
          onContextMenu={(e) => e.preventDefault()}
          onError={() => setFailed(true)}
        />
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onViewFullSize}
      className={`group relative block w-full overflow-hidden rounded-xl bg-gray-100 border border-gray-100 transition-all duration-200 hover:border-primary-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary-400 focus:ring-offset-2 ${className}`}
    >
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
          <div className="h-10 w-10 animate-pulse rounded-full bg-gray-200" />
        </div>
      )}
      <img
        key={src}
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        className={`w-full max-h-64 object-contain transition-all duration-300 group-hover:scale-[1.02] ${loaded ? 'opacity-100' : 'opacity-0'}`}
        onLoad={() => setLoaded(true)}
        onError={handleImageError}
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
      />
      {showLabel && (
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/20 rounded-xl pointer-events-none">
          <div className="flex items-center gap-2 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full shadow-sm">
            <Expand className="w-3.5 h-3.5 text-gray-700" />
            <span className="text-xs font-medium text-gray-700">{labelViewFullSize}</span>
          </div>
        </div>
      )}
    </button>
  )
}

export function SubmissionCard({
  submission,
  groupColor,
  isOwner,
  onGrade,
  t,
  locale,
  onViewImage,
}: {
  submission: Submission
  groupColor: string
  isOwner: boolean
  onGrade: () => void
  t: TimeT
  locale: string
  onViewImage?: (url: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const displayStatus =
    submission.grade === 'approved'
      ? 'approved'
      : submission.grade === 'needs_revision'
        ? 'needs_revision'
        : submission.status

  return (
    <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div className="flex items-start gap-3 p-4">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
          style={{ backgroundColor: groupColor }}
        >
          {initials(submission.childName)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-gray-900">{submission.childName}</p>
            {submission.age && (
              <span className="text-xs text-gray-400">
                {submission.age} {t('yearsOld')}
              </span>
            )}
            <StatusBadge status={displayStatus} t={t} />
          </div>
          {submission.submittedAt && (
            <p className="text-xs text-gray-400 mt-0.5">
              {t('submittedAt', { time: relativeTime(submission.submittedAt, t, locale) })}
            </p>
          )}
          {submission.tasks.some((task) => task.submissionText || task.fileUrl) && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 mt-1.5 text-xs text-blue-600 hover:text-blue-700"
            >
              <FileText className="w-3 h-3" />
              {expanded ? t('hideAnswer') : t('showAnswer')}
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
          {submission.status === 'pending' && !submission.submittedAt && (
            <p className="text-xs text-gray-400 mt-0.5 italic">{t('notSubmitted')}</p>
          )}
        </div>
        {isOwner && submission.status !== 'pending' && (
          <button
            onClick={onGrade}
            className={`shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${submission.grade === 'approved' ? 'bg-green-50 text-green-700 hover:bg-green-100' : submission.grade === 'needs_revision' ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' : 'bg-primary-50 text-primary-700 hover:bg-primary-100'}`}
          >
            {submission.grade ? t('change') : t('check')}
          </button>
        )}
      </div>
      {expanded && submission.tasks.some((task) => task.submissionText || task.fileUrl) && (
        <div className="px-4 pb-4 space-y-3">
          {submission.tasks
            .filter((task) => task.submissionText || task.fileUrl)
            .map((task) => (
              <div key={task.taskId} className="space-y-2">
                {submission.tasks.length > 1 && (
                  <p className="text-xs font-semibold text-gray-500">{task.title}</p>
                )}
                {task.submissionText && (
                  <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm text-blue-900 leading-relaxed">
                    {task.submissionText}
                  </div>
                )}
                {task.fileUrl && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50/80 overflow-hidden">
                    <SubmissionImagePreview
                      key={task.fileUrl}
                      fileUrl={task.fileUrl}
                      onViewFullSize={
                        onViewImage ? () => onViewImage(task.fileUrl!) : () => undefined
                      }
                      className="max-h-72"
                      showLabel={!!onViewImage}
                      labelViewFullSize={t('viewFullSize')}
                      labelPreviewUnavailable={t('previewUnavailable')}
                    />
                  </div>
                )}
              </div>
            ))}
        </div>
      )}
      {submission.feedback && (
        <div className="px-4 pb-4">
          <div
            className={`rounded-lg p-3 text-xs leading-relaxed border ${submission.grade === 'approved' ? 'bg-green-50 border-green-100 text-green-800' : 'bg-amber-50 border-amber-100 text-amber-800'}`}
          >
            <span className="font-semibold">{t('feedbackTitle')} </span>
            {submission.feedback}
          </div>
        </div>
      )}
    </div>
  )
}
