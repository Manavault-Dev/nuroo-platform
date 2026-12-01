'use client'

import { Loader2 } from 'lucide-react'

export function ReportsSpinner() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 flex items-center justify-center min-h-[40vh]">
      <Loader2 className="w-10 h-10 animate-spin text-primary-600" />
    </div>
  )
}
