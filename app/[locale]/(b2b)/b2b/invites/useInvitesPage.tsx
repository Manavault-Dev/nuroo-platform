'use client'

import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient, type ParentJoinLinkView } from '@/lib/b2b/api'
import { useBranding } from '@/lib/b2b/brandingContext'
import { resolveBrandingAccent } from '@/lib/b2b/themePresets'
import { useAlert } from '@/components/ui/AlertDialog'
import { Analytics } from '@/lib/analytics'
import { ChildInvite, InviteCode, valueOrDefault, TabKey } from './invitesHelpers'

export function useInvitesPage() {
  const router = useRouter()
  const t = useTranslations('b2b.pages.invites')
  const { profile, orgId: currentOrgId, isAdmin, isLoading } = usePageAuth()
  const [activeTab, setActiveTab] = useState<TabKey>('group')
  const [invites, setInvites] = useState<InviteCode[]>([])
  const [parentInvites, setParentInvites] = useState<InviteCode[]>([])
  const [creating, setCreating] = useState(false)
  const [creatingParentInvite, setCreatingParentInvite] = useState(false)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const [childInvites, setChildInvites] = useState<ChildInvite[]>([])
  const [childName, setChildName] = useState('')
  const [childGroupLabel, setChildGroupLabel] = useState('')
  const [creatingChildInvite, setCreatingChildInvite] = useState(false)
  const [regeneratingChildId, setRegeneratingChildId] = useState<string | null>(null)
  const [reviewingChildId, setReviewingChildId] = useState<string | null>(null)
  const [showImportModal, setShowImportModal] = useState(false)
  const { alert } = useAlert()
  const currentOrg =
    profile?.organizations.find((org) => org.orgId === currentOrgId) ?? profile?.organizations[0]

  const isSpecialist =
    isAdmin ||
    profile?.organizations?.some((o) => o.orgId === currentOrgId && o.role === 'specialist')

  useEffect(() => {
    if (!isLoading && !profile) {
      router.push('/b2b/login')
      return
    }
    if (!isLoading && profile) {
      if (!profile.organizations?.length) {
        router.push('/b2b/onboarding')
        return
      }
      if (!isSpecialist) {
        router.push(
          profile.organizations[0] ? `/b2b?orgId=${profile.organizations[0].orgId}` : '/b2b'
        )
      }
    }
  }, [isLoading, profile, isSpecialist, router])

  const tJoin = useTranslations('b2b.pages.invites.joinLink')
  const [joinView, setJoinView] = useState<ParentJoinLinkView | undefined>(undefined)
  const [joinRefresh, setJoinRefresh] = useState(0)

  useEffect(() => {
    if (!currentOrgId || !isSpecialist) return
    let cancelled = false
    apiClient
      .getParentJoinLink(currentOrgId)
      .then((view) => !cancelled && setJoinView(view))
      .catch(() => !cancelled && setJoinView({ link: null, pendingCount: 0 }))
    return () => {
      cancelled = true
    }
  }, [currentOrgId, isSpecialist, joinRefresh])

  const handleCreateInvite = async (role: 'specialist' | 'org_admin' = 'specialist') => {
    if (!currentOrgId || !isAdmin) return

    setCreating(true)
    try {
      const newInvite = await apiClient.createInvite(currentOrgId, {
        role,
        expiresInDays: 30,
      })

      setInvites([...invites, { ...newInvite, type: 'specialist' }])
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : t('failedCreateInvite')
      alert(errorMessage, { type: 'error' })
    } finally {
      setCreating(false)
    }
  }

  const handleCreateParentInvite = async () => {
    if (!currentOrgId || !isSpecialist) return

    setCreatingParentInvite(true)
    try {
      const newInvite = await apiClient.createParentInvite(currentOrgId)

      setParentInvites([...parentInvites, { ...newInvite, type: 'parent' }])
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : t('failedCreateParentInvite')
      alert(errorMessage, { type: 'error' })
    } finally {
      setCreatingParentInvite(false)
    }
  }

  const tChild = useTranslations('b2b.pages.invites.childInvites')
  const tChildImport = useTranslations('b2b.pages.invites.childImport')

  const handleCreateChildInvite = async () => {
    if (!currentOrgId || !childName.trim()) return

    setCreatingChildInvite(true)
    try {
      const { child } = await apiClient.createChild(currentOrgId, { firstName: childName.trim() })
      const { token, link } = await apiClient.createChildInvite(currentOrgId, child.id, {
        groupLabel: childGroupLabel.trim() || undefined,
      })
      Analytics.organizationChildAdded({ source: 'invites_page' })
      Analytics.organizationParentInviteCreated({ source: 'invites_page' })

      setChildInvites([
        {
          childId: child.id,
          childName: child.name,
          groupLabel: childGroupLabel.trim() || null,
          token,
          link,
          status: 'pending',
        },
        ...childInvites,
      ])
      setChildName('')
      setChildGroupLabel('')
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : tChild('failedCreateInvite')
      alert(errorMessage, { type: 'error' })
    } finally {
      setCreatingChildInvite(false)
    }
  }

  const handleRegenerateChildInvite = async (invite: ChildInvite) => {
    if (!currentOrgId) return
    setRegeneratingChildId(invite.childId)
    try {
      const { token, link } = await apiClient.createChildInvite(currentOrgId, invite.childId, {
        groupLabel: invite.groupLabel || undefined,
      })
      setChildInvites(
        childInvites.map((ci) =>
          ci.childId === invite.childId ? { ...ci, token, link, status: 'pending' } : ci
        )
      )
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : tChild('failedCreateInvite')
      alert(errorMessage, { type: 'error' })
    } finally {
      setRegeneratingChildId(null)
    }
  }

  const handleReviewClaim = async (childId: string, approve: boolean) => {
    if (!currentOrgId) return
    setReviewingChildId(childId)
    try {
      const { status } = await apiClient.reviewChildInviteClaim(currentOrgId, childId, approve)
      setChildInvites(childInvites.map((ci) => (ci.childId === childId ? { ...ci, status } : ci)))
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : tChild('failedCreateInvite')
      alert(errorMessage, { type: 'error' })
    } finally {
      setReviewingChildId(null)
    }
  }

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code)
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(null), 2000)
  }

  const { branding } = useBranding()
  const brandPrimary = resolveBrandingAccent(branding)
  const logoCropStyle = {
    objectPosition: `${valueOrDefault(branding?.logoPositionX, 50)}% ${valueOrDefault(
      branding?.logoPositionY,
      50
    )}%`,
    transform: `scale(${valueOrDefault(branding?.logoScale, 1)})`,
  }

  const getInviteUrl = (code: string) => {
    return `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/register?invite=${code}`
  }

  const getParentConnectUrl = (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const params = new URLSearchParams({ code })
    if (currentOrgId) params.set('orgId', currentOrgId)
    if (profile?.name) params.set('specialist', profile.name)
    return `${origin}/connect?${params.toString()}`
  }

  const tabs: { key: TabKey; label: string; badge?: number }[] = [
    { key: 'group', label: tJoin('tabLabel'), badge: joinView?.pendingCount },
    { key: 'child', label: tChild('title') },
    { key: 'parent', label: t('parentInvites') },
    ...(isAdmin ? [{ key: 'specialist' as TabKey, label: t('specialistInvites') }] : []),
  ]

  return {
    router,
    t,
    profile,
    currentOrgId,
    isAdmin,
    isLoading,
    activeTab,
    setActiveTab,
    invites,
    setInvites,
    parentInvites,
    setParentInvites,
    creating,
    setCreating,
    creatingParentInvite,
    setCreatingParentInvite,
    copiedCode,
    setCopiedCode,
    childInvites,
    setChildInvites,
    childName,
    setChildName,
    childGroupLabel,
    setChildGroupLabel,
    creatingChildInvite,
    setCreatingChildInvite,
    regeneratingChildId,
    setRegeneratingChildId,
    reviewingChildId,
    setReviewingChildId,
    showImportModal,
    setShowImportModal,
    alert,
    currentOrg,
    isSpecialist,
    tJoin,
    joinView,
    setJoinView,
    joinRefresh,
    setJoinRefresh,
    handleCreateInvite,
    handleCreateParentInvite,
    tChild,
    tChildImport,
    handleCreateChildInvite,
    handleRegenerateChildInvite,
    handleReviewClaim,
    handleCopy,
    branding,
    brandPrimary,
    logoCropStyle,
    getInviteUrl,
    getParentConnectUrl,
    tabs,
  }
}

export type InvitesCtx = ReturnType<typeof useInvitesPage>
