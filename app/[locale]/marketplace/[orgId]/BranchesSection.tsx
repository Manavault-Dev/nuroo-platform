'use client'

import Image from 'next/image'
import { MapPin, Phone, GitBranch } from 'lucide-react'
import type { OrgCtx } from './useOrgPage'

export function BranchesSection({ ctx }: { ctx: OrgCtx }) {
  const { branches, setRequestModal } = ctx

  return (
    <>
      {/* Branches */}
      {branches.length > 0 && (
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-primary-500" />
            Филиалы
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden shadow-sm hover:shadow-md transition-shadow"
              >
                {branch.photoUrl ? (
                  <div className="relative h-32 w-full bg-gray-100 dark:bg-gray-800">
                    <Image
                      src={branch.photoUrl}
                      alt={branch.name}
                      fill
                      sizes="400px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-32 w-full bg-gradient-to-br from-primary-50 to-primary-100 dark:from-primary-900/30 dark:to-primary-900/10 flex items-center justify-center">
                    <GitBranch className="w-8 h-8 text-primary-300" />
                  </div>
                )}
                <div className="p-4">
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                    {branch.name}
                  </h3>
                  {branch.description && (
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2 line-clamp-2">
                      {branch.description}
                    </p>
                  )}
                  <div className="space-y-1 text-xs text-gray-500 dark:text-gray-400 mb-3">
                    {branch.address && (
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{branch.address}</span>
                      </div>
                    )}
                    {branch.phone && (
                      <a
                        href={`tel:${branch.phone}`}
                        className="flex items-center gap-1.5 hover:text-primary-600"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        {branch.phone}
                      </a>
                    )}
                  </div>
                  <button
                    onClick={() => setRequestModal({ branch })}
                    className="w-full py-2.5 rounded-xl border border-primary-200 text-primary-700 dark:text-primary-300 text-sm font-medium hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors"
                  >
                    Записаться в этот филиал
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
