'use client'

import Image from 'next/image'
import { ChevronRight, User } from 'lucide-react'
import type { OrgCtx } from './useOrgPage'

export function SpecialistsList({ ctx }: { ctx: OrgCtx }) {
  const { handleSelectSpecialist, selectedSpecialist, specialists, t } = ctx

  return (
    <>
      {/* Specialists list */}
      <div className="lg:col-span-2">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          {t('specialists')}
        </h2>
        {specialists.length === 0 ? (
          <p className="text-gray-400 text-sm">{t('noSpecialists')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {specialists.map((spec) => (
              <button
                key={spec.id}
                onClick={() => handleSelectSpecialist(spec)}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  selectedSpecialist?.id === spec.id
                    ? 'border-primary-400 bg-primary-50 dark:bg-primary-900/20'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-primary-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-full bg-primary-100 dark:bg-primary-800 overflow-hidden flex items-center justify-center flex-shrink-0">
                    {spec.avatarUrl ? (
                      <Image
                        src={spec.avatarUrl}
                        alt={spec.fullName}
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-primary-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white text-sm truncate">
                      {spec.fullName}
                    </p>
                    {spec.specialization && (
                      <p className="text-gray-400 text-xs truncate">{spec.specialization}</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400 ml-auto flex-shrink-0" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
