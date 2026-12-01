'use client'

import { ArrowLeft, Loader2, BookOpen, Plus } from 'lucide-react'
import { IconBadge } from '@/components/ui/soft'
import { Link } from '@/i18n/navigation'
import { buttonClass } from '@/components/ui/Button'
import { CohortCoverCard } from './CohortCoverCard'
import { CohortBasicInfoCard } from './CohortBasicInfoCard'
import { CohortDatesCard } from './CohortDatesCard'
import { CohortScheduleCard } from './CohortScheduleCard'
import { useNewCohortPage } from './useNewCohortPage'

export default function NewCohortPage() {
  const ctx = useNewCohortPage()
  const { orgId, isAdmin, isSpecialist, authLoading, saving, error, handleSubmit } = ctx

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
      </div>
    )
  }

  if (!isAdmin && !isSpecialist) {
    return (
      <div className="p-6 text-center text-gray-500">
        Только администраторы и специалисты могут создавать группы
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <Link
        href={`/b2b/courses${orgId ? `?orgId=${orgId}` : ''}`}
        className="inline-flex items-center gap-2 rounded-xl px-3 py-2 -ml-3 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-700 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Все группы
      </Link>

      <div className="flex items-center gap-3 mb-6">
        <IconBadge icon={BookOpen} tone="teal" size="lg" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Новая группа (курс)</h1>
          <p className="text-sm text-gray-500">Создайте группу для записи детей</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <CohortCoverCard ctx={ctx} />

        <CohortBasicInfoCard ctx={ctx} />

        <CohortDatesCard ctx={ctx} />

        <CohortScheduleCard ctx={ctx} />

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex gap-3">
          <Link
            href={`/b2b/courses${orgId ? `?orgId=${orgId}` : ''}`}
            className="flex-1 min-h-[48px] px-4 py-3 border border-gray-200 bg-white rounded-2xl text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center justify-center transition-colors"
          >
            Отмена
          </Link>
          <button type="submit" disabled={saving} className={buttonClass('primary', true)}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Создать группу
          </button>
        </div>
      </form>
    </div>
  )
}
