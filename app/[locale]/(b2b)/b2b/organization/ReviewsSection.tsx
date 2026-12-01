'use client'

import { Loader2, Star, ShieldCheck, ShieldOff } from 'lucide-react'
import type { OrganizationCtx } from './useOrganizationPage'

export function ReviewsSection({ ctx }: { ctx: OrganizationCtx }) {
  const {
    averageRating,
    handleToggleReviewStatus,
    reviewCount,
    reviews,
    reviewsError,
    reviewsLoading,
    togglingReview,
  } = ctx

  return (
    <>
      {/* ── Reviews ── */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-base font-semibold text-gray-900">Отзывы</h3>
            <p className="text-sm text-gray-500 mt-0.5">Отзывы клиентов о вашем центре</p>
          </div>
          {reviewCount > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-xl">
              <span className="text-lg font-bold text-amber-600">{averageRating.toFixed(1)}</span>
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-4 h-4 ${s <= Math.round(averageRating) ? 'text-amber-400 fill-amber-400' : 'text-gray-200 fill-gray-200'}`}
                  />
                ))}
              </div>
              <span className="text-sm text-gray-500">{reviewCount} отз.</span>
            </div>
          )}
        </div>

        {reviewsError && <p className="text-sm text-red-600 mb-3">{reviewsError}</p>}

        {reviewsLoading ? (
          <div className="flex items-center gap-2 text-sm text-gray-400 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            Загружаем отзывы...
          </div>
        ) : reviews.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <Star className="w-8 h-8 mx-auto mb-2 text-gray-200" />
            <p className="text-sm">Отзывов пока нет</p>
            <p className="text-xs mt-1">Они появятся, когда клиенты оставят первые оценки</p>
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((review) => (
              <div
                key={review.id}
                className={`flex gap-3 p-4 rounded-xl border transition-colors ${
                  review.status === 'removed'
                    ? 'border-gray-100 bg-gray-50 opacity-60'
                    : 'border-gray-100 bg-white'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center shrink-0 text-primary-700 font-bold text-sm">
                  {review.authorName.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-sm font-semibold text-gray-900">{review.authorName}</span>
                    {review.isVerifiedEnrollment && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-100">
                        Клиент
                      </span>
                    )}
                    <div className="flex gap-0.5 ml-auto">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${s <= review.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200 fill-gray-200'}`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed">{review.text}</p>
                  <p className="text-xs text-gray-400 mt-1.5">
                    {new Date(review.createdAt).toLocaleDateString('ru-RU', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingReview === review.id}
                  onClick={() => handleToggleReviewStatus(review)}
                  title={review.status === 'published' ? 'Скрыть отзыв' : 'Опубликовать отзыв'}
                  className="shrink-0 p-1.5 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors disabled:opacity-50"
                >
                  {togglingReview === review.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : review.status === 'published' ? (
                    <ShieldOff className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-teal-500" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
