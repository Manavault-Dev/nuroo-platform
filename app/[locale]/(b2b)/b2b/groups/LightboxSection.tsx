'use client'

import { Lightbox } from './Lightbox'
import type { GroupsCtx } from './useGroupsPage'

export function LightboxSection({ ctx }: { ctx: GroupsCtx }) {
  const { lightboxUrl, setLightboxUrl, t } = ctx

  return (
    <>
      {/* ── Image lightbox (view only) ───────────────────────────────────────── */}
      {lightboxUrl && (
        <Lightbox
          url={lightboxUrl}
          onClose={() => setLightboxUrl(null)}
          closeHint={t('lightboxCloseHint')}
          closeLabel={t('close')}
        />
      )}
    </>
  )
}
