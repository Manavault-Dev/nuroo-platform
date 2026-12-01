'use client'

import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'

export function ContentHeader({ ctx }: { ctx: ContentCtx }) {
  const { subtitle, title } = ctx

  return (
    <>
      {/* Header */}
      <div className={s.header}>
        <h1 className={s.title}>{title}</h1>
        <p className={s.subtitle}>{subtitle}</p>
      </div>
    </>
  )
}
