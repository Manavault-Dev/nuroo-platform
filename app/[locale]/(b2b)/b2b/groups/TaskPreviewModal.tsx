'use client'

import { X, Loader2, Clock, Target, Lightbulb } from 'lucide-react'
import type { GroupsCtx } from './useGroupsPage'

export function TaskPreviewModal({ ctx }: { ctx: GroupsCtx }) {
  const { previewTaskData, previewTaskLoading, setPreviewTaskData, tAssign } = ctx

  return (
    <>
      {/* ── Task preview modal ───────────────────────────────────────────────── */}
      {(previewTaskData || previewTaskLoading) && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setPreviewTaskData(null)
          }}
        >
          <div
            className="relative mx-auto flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-primary-400" />
                <span className="text-xs font-medium text-gray-500">{tAssign('previewAs')}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTaskData(null)}
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewTaskLoading ? (
              <div className="flex flex-1 items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-primary-500" />
              </div>
            ) : previewTaskData ? (
              <div className="flex-1 overflow-y-auto">
                {/* Media */}
                {(previewTaskData.imageUrl || previewTaskData.thumbnailUrl) && (
                  <div className="relative aspect-video w-full overflow-hidden bg-gray-100">
                    <img
                      src={previewTaskData.imageUrl || previewTaskData.thumbnailUrl}
                      alt={previewTaskData.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                {previewTaskData.videoUrl && !previewTaskData.imageUrl && (
                  <div className="flex aspect-video w-full items-center justify-center bg-gray-900">
                    <video
                      src={previewTaskData.videoUrl}
                      controls
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}

                <div className="space-y-5 p-5">
                  {/* Title + badges */}
                  <div>
                    <h2 className="text-xl font-bold leading-tight text-gray-900">
                      {previewTaskData.title || tAssign('untitled')}
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {previewTaskData.category && (
                        <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                          {previewTaskData.category}
                        </span>
                      )}
                      {previewTaskData.difficulty && (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${previewTaskData.difficulty === 'easy' ? 'bg-green-100 text-green-700' : previewTaskData.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}
                        >
                          {tAssign(
                            previewTaskData.difficulty === 'easy'
                              ? 'difficultyEasy'
                              : previewTaskData.difficulty === 'medium'
                                ? 'difficultyMedium'
                                : 'difficultyHard'
                          )}
                        </span>
                      )}
                      {previewTaskData.estimatedDuration && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs text-gray-600">
                          <Clock className="h-3 w-3" />
                          {previewTaskData.estimatedDuration} {tAssign('previewMinutes')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-sm leading-relaxed text-gray-600">
                    {previewTaskData.description || (
                      <span className="italic text-gray-400">
                        {tAssign('previewNoDescription')}
                      </span>
                    )}
                  </p>

                  {/* Instructions */}
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-gray-800">
                      {tAssign('previewInstructions')}
                    </h3>
                    {previewTaskData.instructions?.filter(Boolean).length > 0 ? (
                      <ol className="space-y-2">
                        {previewTaskData.instructions
                          .filter(Boolean)
                          .map((step: string, i: number) => (
                            <li key={i} className="flex gap-3 text-sm text-gray-700">
                              <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary-500 text-[11px] font-bold text-white">
                                {i + 1}
                              </span>
                              <span className="leading-relaxed">{step}</span>
                            </li>
                          ))}
                      </ol>
                    ) : (
                      <p className="text-sm italic text-gray-400">
                        {tAssign('previewNoInstructions')}
                      </p>
                    )}
                  </div>

                  {/* Parent tip */}
                  {previewTaskData.parentTip && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="mb-1.5 flex items-center gap-2">
                        <Lightbulb className="h-4 w-4 text-amber-600" />
                        <span className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                          {tAssign('previewParentTip')}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-amber-900">
                        {previewTaskData.parentTip}
                      </p>
                    </div>
                  )}

                  {/* Expected result */}
                  {previewTaskData.expectedResult && (
                    <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                      <div className="mb-1.5 flex items-center gap-2">
                        <Target className="h-4 w-4 text-green-600" />
                        <span className="text-xs font-semibold uppercase tracking-wide text-green-700">
                          {tAssign('previewExpectedResult')}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-green-900">
                        {previewTaskData.expectedResult}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* Footer */}
            <div className="flex justify-end border-t border-gray-100 bg-gray-50 px-4 py-3">
              <button
                type="button"
                onClick={() => setPreviewTaskData(null)}
                className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
              >
                {tAssign('previewClose')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
