'use client'

import { Link } from '@/i18n/navigation'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Building2, PanelLeftClose, PanelLeftOpen, Plug, Shield, X } from 'lucide-react'
import { clsx } from 'clsx'
import { buildNavGroups } from '@/components/b2b/sidebarNav'
import { NavLink, logoCropStyle } from '@/components/b2b/sidebarParts'
import { PoweredByNuroo } from '@/components/b2b/PoweredByNuroo'
import { isRailExpanded } from '@/lib/b2b/sidebarRail'
import { type SpecialistProfile } from '@/lib/b2b/api'
import { useBranding } from '@/lib/b2b/brandingContext'
import { useAuth } from '@/lib/b2b/AuthContext'
import { usePlatformAdminView } from '@/lib/b2b/platformAdminView'
import { db as _db } from '@/lib/firebase/config'
import { doc, getDoc, type Firestore } from 'firebase/firestore'

const db = _db as Firestore
import { usePlan } from '@/lib/b2b/planContext'
import { usePlanGate } from '@/lib/b2b/planGate'

interface SidebarProps {
  profile: SpecialistProfile | null
  currentOrgId?: string
  isMobileOpen?: boolean
  isClosing?: boolean
  onMobileClose?: () => void
  /** computer screens: the full menu is pinned open (default) or a rail of icons */
  pinned?: boolean
  onTogglePinned?: () => void
}

export function Sidebar({
  profile,
  currentOrgId,
  isMobileOpen = false,
  isClosing = false,
  onMobileClose,
  pinned = true,
  onTogglePinned,
}: SidebarProps) {
  const pathname = usePathname()
  const t = useTranslations('b2b.sidebar')
  const currentOrg =
    profile?.organizations.find((org) => org.orgId === currentOrgId) || profile?.organizations[0]
  const isOrgAdmin = currentOrg?.role === 'admin'

  const { branding } = useBranding()
  const { meetsPlan, earlyAccess } = usePlan()
  const { isBusiness, can } = usePlanGate()
  const { user } = useAuth()

  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  useEffect(() => {
    if (!user || !_db) return
    void getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        const data = snap.data() as Record<string, unknown> | undefined
        setIsPlatformAdmin(data?.platformRole === 'platform_admin')
      })
      .catch((_err) => {
        /* platform admin check is best-effort */
      })
  }, [user])
  const { view: adminView, setView: setAdminView } = usePlatformAdminView()
  // The founder sees platform tools only (no children/groups/billing of an org) unless
  // they deliberately switch to their own organization's cabinet.
  const platformMode = isPlatformAdmin && adminView === 'platform'
  const canUseOrgView = !!profile && profile.organizations.length > 0
  const displayName = platformMode ? 'Nuroo' : branding?.name || currentOrg?.orgName || 'Nuroo'
  const displayLogo = platformMode ? null : branding?.logo || currentOrg?.logoUrl || null
  const logoCropSource = branding?.logo ? branding : currentOrg

  const pathForMatch = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '') || pathname
  const isActive = (href: string) => {
    const path = href.split('?')[0]
    if (path === '/b2b') return pathForMatch === '/b2b' || pathForMatch === '/b2b/'
    return pathForMatch.startsWith(path)
  }

  const { groups, settingsItem } = buildNavGroups({
    t,
    currentOrgId,
    isOrgAdmin,
    isBusiness,
    isPlatformAdmin,
    platformMode,
    hideBilling: earlyAccess,
  })

  const mobileOpen = isMobileOpen && !isClosing

  // ── Computer rail: icons only, the full menu while the pointer or focus is on it ──
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (hoverTimer.current && clearTimeout(hoverTimer.current)), [])

  const canHover = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(min-width: 768px) and (hover: hover)').matches
  const setHoverSoon = useCallback((value: boolean) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    // A short delay each way: a pointer crossing the rail must not make it flicker.
    hoverTimer.current = setTimeout(() => setHovering(value), value ? 120 : 220)
  }, [])

  const expanded = isRailExpanded({ pinned, hovering, focused })
  const collapsed = !expanded
  const floating = expanded && !pinned // open over the page, not pushing it

  return (
    <div
      onMouseEnter={() => canHover() && setHoverSoon(true)}
      onMouseLeave={() => setHoverSoon(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
      }}
      className={clsx(
        'b2b-sidebar fixed inset-y-0 left-0 w-[17rem] max-w-[min(320px,calc(100vw-2rem))] h-[100dvh] md:top-0 md:bottom-0 md:max-w-none md:h-screen flex flex-col overflow-hidden bg-white border-r border-gray-100',
        expanded ? 'md:w-[17rem]' : 'md:w-[4.5rem]',
        mobileOpen ? 'z-50' : floating ? 'z-[38] md:z-[45]' : 'z-[38] md:z-30',
        floating && 'md:shadow-2xl',
        'transition-[transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] md:transition-[width,box-shadow] md:duration-200 md:ease-out',
        mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
        !mobileOpen ? 'pointer-events-none md:pointer-events-auto' : ''
      )}
    >
      {/* Mobile close */}
      <div className="b2b-sidebar-close-row md:hidden flex items-center justify-end p-2 border-b border-gray-100 shrink-0">
        <button
          type="button"
          onClick={onMobileClose}
          className="b2b-sidebar-close-btn flex items-center justify-center w-10 h-10 rounded-xl text-gray-400 hover:bg-gray-100 transition-colors"
          aria-label={t('closeMenu')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <aside className="flex-1 flex flex-col min-h-0 overflow-hidden w-full">
        {/* Identity — one block, org name appears exactly once */}
        <div
          className={clsx(
            'b2b-sidebar-divider px-4 py-5 border-b border-gray-100 shrink-0',
            collapsed && 'md:px-0'
          )}
        >
          <Link
            href={currentOrgId ? `/b2b?orgId=${currentOrgId}` : '/b2b'}
            className={clsx(
              'flex items-center gap-3.5 min-w-0',
              collapsed && 'md:justify-center md:gap-0'
            )}
            onClick={onMobileClose}
            aria-label={displayName}
          >
            {displayLogo ? (
              <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5">
                <img
                  src={displayLogo}
                  alt={displayName}
                  className="h-full w-full object-cover"
                  style={logoCropStyle(logoCropSource)}
                />
              </div>
            ) : (
              <Image
                src="/Logo.svg"
                alt="Nuroo"
                width={48}
                height={48}
                className="rounded-2xl flex-shrink-0 shadow-sm"
                unoptimized
              />
            )}
            <div className={clsx('flex-1 min-w-0', collapsed && 'md:hidden')}>
              <span
                className="b2b-sidebar-org-name text-[17px] font-bold text-gray-900 block leading-snug"
                style={{
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  wordBreak: 'break-word',
                }}
              >
                {displayName}
              </span>
              <span className="b2b-sidebar-role text-sm text-primary-500 font-semibold leading-tight mt-1 block">
                {platformMode ? t('platformAdminRole') : isOrgAdmin ? t('admin') : t('b2bPlatform')}
              </span>
            </div>
          </Link>
        </div>

        {/* Nav — no section labels, groups separated by thin dividers */}
        <nav
          className={clsx(
            'flex-1 overflow-y-auto overscroll-contain px-4 py-4',
            collapsed && 'md:px-3'
          )}
        >
          {onTogglePinned && (
            <button
              type="button"
              onClick={onTogglePinned}
              aria-pressed={pinned}
              aria-label={pinned ? t('collapseMenu') : t('pinMenu')}
              title={collapsed ? t('pinMenu') : undefined}
              className={clsx(
                'b2b-nav-link mb-2 hidden md:flex items-center gap-3.5 rounded-2xl px-4 min-h-[40px] w-full text-sm font-medium transition-colors',
                collapsed && 'md:justify-center md:px-0 md:gap-0'
              )}
            >
              {pinned ? (
                <PanelLeftClose className="w-[20px] h-[20px] shrink-0 b2b-nav-icon-idle" />
              ) : (
                <PanelLeftOpen className="w-[20px] h-[20px] shrink-0 b2b-nav-icon-idle" />
              )}
              <span className={clsx('truncate', collapsed && 'md:hidden')}>
                {pinned ? t('collapseMenu') : t('pinMenu')}
              </span>
            </button>
          )}
          {isPlatformAdmin && !platformMode && (
            <Link
              href="/b2b/admin/pulse"
              onClick={() => {
                setAdminView('platform')
                onMobileClose?.()
              }}
              aria-label={t('switchToPlatform')}
              title={collapsed ? t('switchToPlatform') : undefined}
              className={clsx(
                'mb-3 flex items-center gap-2.5 rounded-2xl border border-primary-100 bg-primary-50 px-4 py-3 text-sm font-semibold text-primary-700 shadow-sm hover:bg-primary-100 transition-colors',
                collapsed && 'md:justify-center md:px-0 md:gap-0'
              )}
            >
              <Shield className="w-[18px] h-[18px] shrink-0" />
              <span className={clsx(collapsed && 'md:hidden')}>{t('switchToPlatform')}</span>
            </Link>
          )}
          <div className="space-y-1">
            {groups.map((group, gi) => (
              <div key={group.labelKey}>
                {gi > 0 && (
                  <div
                    className={clsx(
                      'b2b-sidebar-divider my-2.5 mx-3.5 border-t border-gray-100',
                      collapsed && 'md:mx-2'
                    )}
                  />
                )}
                {group.items
                  .filter((item) => !item.businessFeature || can(item.businessFeature))
                  .filter((item) => !item.businessOnly || isBusiness)
                  .map((item) => (
                    <NavLink
                      key={item.href}
                      item={item}
                      active={isActive(item.href)}
                      onClick={onMobileClose}
                      isLocked={!!item.requiredPlan && !meetsPlan(item.requiredPlan)}
                      collapsed={collapsed}
                    />
                  ))}
              </div>
            ))}
          </div>

          {/* Settings */}
          <div className="b2b-sidebar-divider mt-2.5 pt-2.5 border-t border-gray-100">
            <NavLink
              item={settingsItem}
              active={isActive(settingsItem.href)}
              onClick={onMobileClose}
              collapsed={collapsed}
            />
            {!platformMode && (
              <NavLink
                item={{ href: '/b2b/integrations', labelKey: t('integrations'), icon: Plug }}
                active={isActive('/b2b/integrations')}
                onClick={onMobileClose}
                collapsed={collapsed}
              />
            )}
          </div>

          {platformMode && canUseOrgView && (
            <div className="b2b-sidebar-divider mt-2.5 pt-2.5 border-t border-gray-100">
              <Link
                href="/b2b"
                onClick={() => {
                  setAdminView('org')
                  onMobileClose?.()
                }}
                aria-label={t('switchToOrg')}
                title={collapsed ? t('switchToOrg') : undefined}
                className={clsx(
                  'flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors',
                  collapsed && 'md:justify-center md:px-0 md:gap-0'
                )}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className={clsx(collapsed && 'md:hidden')}>{t('switchToOrg')}</span>
              </Link>
            </div>
          )}

          {/* Switch org — only shown when user belongs to multiple orgs */}
          {!platformMode && profile && profile.organizations.length > 1 && (
            <div
              className={clsx(
                'b2b-sidebar-divider mt-2 pt-2 border-t border-gray-100',
                collapsed && 'md:hidden'
              )}
            >
              <p className="b2b-sidebar-muted-text px-3 mb-1 text-[10px] font-semibold text-gray-400 uppercase tracking-widest">
                {t('switchCenter')}
              </p>
              <div className="space-y-0.5">
                {profile.organizations.map((org) => (
                  <Link
                    key={org.orgId}
                    href={`/b2b?orgId=${org.orgId}`}
                    onClick={onMobileClose}
                    className={clsx(
                      'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13px] transition-colors',
                      org.orgId === currentOrgId
                        ? 'b2b-org-switch-active bg-primary-50 text-primary-700 font-medium'
                        : 'b2b-org-switch-link text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                    )}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="flex-1 truncate">{org.orgName}</span>
                    {org.role === 'admin' && (
                      <span className="text-[10px] text-primary-500 font-medium">{t('admin')}</span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>

        {!isBusiness && !isPlatformAdmin && (
          <div className={clsx('shrink-0 px-4 pb-3', collapsed && 'md:hidden')}>
            <Link
              href="/b2b/billing"
              className="flex flex-col gap-0.5 w-full rounded-2xl bg-gradient-to-r from-violet-500 to-purple-600 px-4 py-3.5 text-white shadow-md shadow-violet-500/25 hover:from-violet-600 hover:to-purple-700 transition-all"
            >
              <span className="text-[13px] font-bold leading-tight">Nuroo Business</span>
              <span className="text-[11px] opacity-80 leading-tight">
                Команда, отчёты, финансы →
              </span>
            </Link>
          </div>
        )}
        <div
          className={clsx(
            'b2b-sidebar-footer shrink-0 border-t border-gray-100 px-4 py-3',
            collapsed && 'md:hidden'
          )}
        >
          <PoweredByNuroo label={t('poweredBy')} size="xs" className="max-w-full" />
        </div>
      </aside>
    </div>
  )
}
