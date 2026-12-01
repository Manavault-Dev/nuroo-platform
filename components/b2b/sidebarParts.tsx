'use client'

'use client'

import { Link } from '@/i18n/navigation'
import { ChevronRight } from 'lucide-react'
import { clsx } from 'clsx'
import { useBranding } from '@/lib/b2b/brandingContext'

import type { NavItem } from '@/components/b2b/sidebarNav'

function valueOrDefault(value: number | null | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function logoCropStyle(
  image:
    | ReturnType<typeof useBranding>['branding']
    | {
        logoPositionX?: number | null
        logoPositionY?: number | null
        logoScale?: number | null
      }
    | null
    | undefined
) {
  return {
    objectPosition: `${valueOrDefault(image?.logoPositionX, 50)}% ${valueOrDefault(
      image?.logoPositionY,
      50
    )}%`,
    transform: `scale(${valueOrDefault(image?.logoScale, 1)})`,
  }
}

export function NavLink({
  item,
  active,
  onClick,
  isLocked,
  collapsed,
}: {
  item: NavItem
  active: boolean
  onClick?: () => void
  isLocked?: boolean
  /** computer rail: only the icon shows */
  collapsed?: boolean
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-label={item.labelKey}
      title={collapsed ? item.labelKey : undefined}
      className={clsx(
        'flex items-center gap-3.5 px-4 py-3 rounded-2xl text-[16px] font-medium transition-all min-h-[48px] group',
        collapsed && 'md:justify-center md:px-0 md:gap-0',
        active ? 'b2b-nav-active font-bold shadow-sm' : 'b2b-nav-link',
        isLocked && 'opacity-70'
      )}
    >
      <Icon
        className={clsx(
          'w-[21px] h-[21px] shrink-0 transition-colors',
          active ? 'b2b-nav-icon-active' : 'b2b-nav-icon-idle'
        )}
      />
      <span className={clsx('flex-1 truncate', collapsed && 'md:hidden')}>{item.labelKey}</span>
      {isLocked && (
        <span
          className={clsx(
            collapsed && 'md:hidden',
            'flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-purple-50 text-purple-500 dark:bg-purple-900/30 dark:text-purple-300 leading-none whitespace-nowrap shrink-0 border border-purple-100 dark:border-purple-700'
          )}
        >
          🔒
        </span>
      )}
      {!isLocked && active && (
        <ChevronRight
          className={clsx(
            'w-[17px] h-[17px] b2b-nav-icon-active shrink-0 opacity-60',
            collapsed && 'md:hidden'
          )}
        />
      )}
    </Link>
  )
}
