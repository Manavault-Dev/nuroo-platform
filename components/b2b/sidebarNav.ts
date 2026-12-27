'use client'

import { useTranslations } from 'next-intl'
import {
  Activity,
  Baby,
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarHeart,
  ClipboardCheck,
  CreditCard,
  Gift,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Megaphone,
  MonitorPlay,
  Network,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserX,
  UserRoundCheck,
  UsersRound,
  Users,
  Wallet,
} from 'lucide-react'

import { type PlanId } from '@/lib/pricing/planFeatureConfig'
import { type BusinessFeature } from '@/lib/b2b/planGate'

export interface NavItem {
  href: string
  labelKey: string
  icon: React.ElementType
  /** Legacy billing plan gate (starter/growth/enterprise) */
  requiredPlan?: PlanId
  /** Nuroo product plan gate — locks item for nuroo ($15) users */
  businessFeature?: BusinessFeature
  /** Hide this item for nuroo (specialist) plan users — show only for nuroo_business */
  businessOnly?: boolean
}

export interface NavGroup {
  labelKey: string
  items: NavItem[]
}

export interface NavInput {
  t: ReturnType<typeof useTranslations>
  currentOrgId?: string
  isOrgAdmin: boolean
  isBusiness: boolean
  isPlatformAdmin: boolean
  /** the founder's platform-only view */
  platformMode: boolean
  /** free early access: there is nothing to pay, so the billing page is not offered */
  hideBilling?: boolean
}

/** The menu: which groups and items a person sees, from their role and plan. */
export function buildNavGroups({
  t,
  currentOrgId,
  isOrgAdmin,
  isBusiness,
  isPlatformAdmin,
  platformMode,
  hideBilling = false,
}: NavInput) {
  const withOrg = (path: string) => (currentOrgId ? `${path}?orgId=${currentOrgId}` : path)

  // ── Navigation groups ─────────────────────────────────────────────────────

  const coreGroup: NavGroup = {
    labelKey: 'core',
    items: [
      {
        href: currentOrgId ? `/b2b?orgId=${currentOrgId}` : '/b2b',
        labelKey: t('dashboard'),
        icon: LayoutDashboard,
      },
      { href: withOrg('/b2b/children'), labelKey: t('children'), icon: Baby },
      { href: withOrg('/b2b/groups'), labelKey: t('groups'), icon: Users },
      { href: withOrg('/b2b/news'), labelKey: t('news'), icon: Megaphone },
      {
        href: withOrg('/b2b/assignments'),
        labelKey: t('assignments'),
        icon: ClipboardCheck,
      },
    ],
  }

  const operationsGroup: NavGroup = {
    labelKey: 'operations',
    items: [
      {
        href: withOrg('/b2b/reports'),
        labelKey: t('reports'),
        icon: BarChart3,
        businessFeature: 'reports' as BusinessFeature,
      },
      { href: withOrg('/b2b/courses'), labelKey: t('courses'), icon: GraduationCap },
      { href: withOrg('/b2b/video-courses'), labelKey: 'Видеокурсы', icon: MonitorPlay },
      { href: withOrg('/b2b/bookings'), labelKey: t('bookings'), icon: CalendarCheck },
      { href: withOrg('/b2b/events'), labelKey: t('events'), icon: CalendarHeart },
      {
        href: withOrg('/b2b/attendance'),
        labelKey: t('attendance'),
        icon: UserRoundCheck,
        requiredPlan: 'enterprise' as PlanId,
        businessFeature: 'attendance' as BusinessFeature,
      },
      ...(isOrgAdmin
        ? [
            {
              href: `${withOrg('/b2b/finance')}${currentOrgId ? '&tab=invoices' : '?tab=invoices'}`,
              labelKey: t('finance'),
              icon: Wallet,
              requiredPlan: 'enterprise' as PlanId,
              businessFeature: 'org_finance' as BusinessFeature,
            },
            {
              href: withOrg('/b2b/branches'),
              labelKey: t('branches'),
              icon: Network,
              requiredPlan: 'enterprise' as PlanId,
              businessFeature: 'branches' as BusinessFeature,
            },
            {
              href: withOrg('/b2b/leads'),
              labelKey: 'Заявки',
              icon: Inbox,
              requiredPlan: 'growth' as PlanId,
              businessFeature: 'advanced_crm' as BusinessFeature,
            },
          ]
        : []),
    ],
  }

  const teamGroup: NavGroup = {
    labelKey: 'teamSection',
    items: [
      ...(isOrgAdmin
        ? [
            {
              href: withOrg('/b2b/team'),
              labelKey: t('specialists'),
              icon: UsersRound,
              businessFeature: 'team_management' as BusinessFeature,
            },
          ]
        : []),
      {
        href: withOrg('/b2b/invites'),
        labelKey: t('inviteCodes'),
        icon: UserPlus,
      },
    ],
  }

  const adminGroup: NavGroup | null = isOrgAdmin
    ? {
        labelKey: 'adminSection',
        items: [
          {
            href: withOrg('/b2b/organization'),
            labelKey: isBusiness ? t('organization') : t('profile'),
            icon: Building2,
          },
          ...(hideBilling
            ? []
            : [{ href: withOrg('/b2b/billing'), labelKey: t('billing'), icon: CreditCard }]),
        ],
      }
    : null

  const settingsItem: NavItem = {
    href: '/b2b/settings',
    labelKey: t('settings'),
    icon: Settings,
  }

  const platformAdminGroup: NavGroup | null = isPlatformAdmin
    ? {
        labelKey: 'System',
        items: [
          {
            href: '/b2b/admin/metrics',
            labelKey: 'Метрики',
            icon: TrendingUp,
          },
          {
            href: '/b2b/admin/revenue',
            labelKey: 'Доходы',
            icon: Wallet,
          },
          {
            href: '/b2b/admin/people',
            labelKey: 'Люди и организации',
            icon: UsersRound,
          },
          {
            href: '/b2b/admin/sources',
            labelKey: 'Скачивания и источники',
            icon: Network,
          },
          {
            href: '/b2b/admin/pulse',
            labelKey: 'Пульс',
            icon: Activity,
          },
          {
            href: '/b2b/admin/accounts',
            labelKey: 'Аккаунты',
            icon: UserX,
          },
          {
            href: '/b2b/admin/system',
            labelKey: 'App Control',
            icon: ShieldCheck,
          },
          {
            href: '/b2b/admin/catalog',
            labelKey: 'Каталог организаций',
            icon: Building2,
          },
          {
            href: '/b2b/admin/org-claims',
            labelKey: 'Заявки на подключение',
            icon: UserCheck,
          },
          {
            href: '/b2b/admin/access',
            labelKey: 'Доступ организаций',
            icon: Gift,
          },
        ],
      }
    : null

  const groups =
    platformMode && platformAdminGroup
      ? [platformAdminGroup]
      : [
          coreGroup,
          operationsGroup,
          teamGroup,
          ...(adminGroup ? [adminGroup] : []),
          ...(platformAdminGroup ? [platformAdminGroup] : []),
        ]

  return { groups, settingsItem }
}
