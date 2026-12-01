'use client'

import clsx from 'clsx'
import { memberDisplayName } from '@/components/b2b/bookings/bookingFormat'
import type { ScheduleCtx } from './useScheduleTab'

export function SpecialistPicker({ ctx }: { ctx: ScheduleCtx }) {
  const { isAdmin, selectedUid, setSelectedUid, t, team } = ctx

  return (
    <>
      {/* Specialist picker */}
      {isAdmin && (
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm font-medium text-gray-500">{t('specialistFilterLabel')}</span>
          <div className="flex gap-2 flex-wrap">
            {team.map((m) => (
              <button
                key={m.uid}
                onClick={() => setSelectedUid(m.uid)}
                className={clsx(
                  'px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                  selectedUid === m.uid
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-white border border-gray-200 text-gray-600 hover:border-primary-300 hover:text-primary-600'
                )}
              >
                {memberDisplayName(m.name, t('unnamedSpecialist'))}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
