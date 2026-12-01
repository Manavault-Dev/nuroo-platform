'use client'

import type { BrandCtx } from './useBrandPage'

export function BrandFooterNote({ ctx }: { ctx: BrandCtx }) {
  const { t } = ctx

  return (
    <>
      {/* Footer note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <strong>{t('poweredByNote')}</strong> {t('poweredByDesc')}
      </div>
    </>
  )
}
