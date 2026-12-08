'use client'

import { useCallback, useState } from 'react'
import { ApiError, apiClient } from '@/lib/b2b/api'
import type { Group, GroupCandidate, GroupChild, TimeT } from './types'

interface Options {
  orgId: string | null
  selectedGroup: Group | null
  /** an administrator changes the members of any group of the centre */
  isOrgAdmin: boolean
  canManageGroup: (group: Group | null | undefined) => boolean
  t: TimeT
  showToast: (message: string, type?: 'success' | 'error') => void
  confirm: (message: string) => Promise<boolean>
  /** the group's counts changed: the card and the panel show the new ones */
  onCounts: (groupId: string, counts: { childCount: number; parentCount: number }) => void
}

const countsOf = (members: GroupChild[]) => ({
  childCount: members.length,
  parentCount: new Set(members.map((m) => m.parentUserId).filter(Boolean)).size,
})

/**
 * The children of the open group: who is in it, adding children of the centre (a parent
 * connected or not), taking one out, and disconnecting a parent from the centre.
 */
export function useGroupMembers({
  orgId,
  selectedGroup,
  isOrgAdmin,
  canManageGroup,
  t,
  showToast,
  confirm,
  onCounts,
}: Options) {
  const [members, setMembers] = useState<GroupChild[]>([])
  const [showAddChildren, setShowAddChildren] = useState(false)
  const [candidates, setCandidates] = useState<GroupCandidate[]>([])
  const [loadingCandidates, setLoadingCandidates] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [childSearch, setChildSearch] = useState('')
  const [addingChildren, setAddingChildren] = useState(false)
  const [removingChild, setRemovingChild] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)

  const canManageMembers = useCallback(
    (group: Group | null | undefined) => !!group && (isOrgAdmin || canManageGroup(group)),
    [isOrgAdmin, canManageGroup]
  )

  const errorText = (e: unknown) =>
    e instanceof ApiError && e.code === 'CHILDREN_NOT_AVAILABLE'
      ? t('errorChildrenNotAvailable')
      : e instanceof Error && e.message
        ? e.message
        : t('errorGeneric')

  const update = (next: GroupChild[]) => {
    setMembers(next)
    if (selectedGroup) onCounts(selectedGroup.id, countsOf(next))
  }

  const reloadMembers = async () => {
    if (!orgId || !selectedGroup) return
    const detail = await apiClient.getGroup(orgId, selectedGroup.id, selectedGroup.ownerId)
    update((detail.group?.children as GroupChild[] | undefined) ?? [])
  }

  const closeAddChildren = () => {
    setShowAddChildren(false)
    setPicked(new Set())
    setChildSearch('')
  }

  const openAddChildren = async () => {
    if (!orgId || !selectedGroup) return
    setPicked(new Set())
    setChildSearch('')
    setCandidates([])
    setShowAddChildren(true)
    setLoadingCandidates(true)
    try {
      const res = await apiClient.getGroupCandidates(orgId, selectedGroup.id, selectedGroup.ownerId)
      setCandidates(res.children)
    } catch (e: unknown) {
      setShowAddChildren(false)
      showToast(e instanceof Error && e.message ? e.message : t('errorLoadChildren'), 'error')
    } finally {
      setLoadingCandidates(false)
    }
  }

  const togglePicked = (childId: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(childId)) next.delete(childId)
      else next.add(childId)
      return next
    })

  const addPicked = async () => {
    if (!orgId || !selectedGroup || picked.size === 0) return
    setAddingChildren(true)
    try {
      const res = await apiClient.addChildrenToGroup(
        orgId,
        selectedGroup.id,
        [...picked],
        selectedGroup.ownerId
      )
      await reloadMembers()
      closeAddChildren()
      showToast(t('toastChildrenAdded', { count: res.added }))
    } catch (e: unknown) {
      showToast(errorText(e), 'error')
    } finally {
      setAddingChildren(false)
    }
  }

  const removeChild = async (child: GroupChild) => {
    if (!orgId || !selectedGroup) return
    if (!(await confirm(t('confirmRemoveChild', { name: child.name })))) return
    setRemovingChild(child.childId)
    try {
      await apiClient.removeChildFromGroup(
        orgId,
        selectedGroup.id,
        child.childId,
        selectedGroup.ownerId
      )
      update(members.filter((m) => m.childId !== child.childId))
      showToast(t('toastChildRemoved', { name: child.name }))
    } catch (e: unknown) {
      showToast(errorText(e), 'error')
    } finally {
      setRemovingChild(null)
    }
  }

  /** The parent leaves the centre: their children leave the roster, and so the groups. */
  const disconnectParent = async (child: GroupChild) => {
    if (!orgId || !isOrgAdmin || !child.parentUserId) return
    if (!(await confirm(t('confirmDisconnectParent')))) return
    const parentUserId = child.parentUserId
    setDisconnecting(parentUserId)
    try {
      await apiClient.disconnectParent(orgId, parentUserId)
      update(members.filter((m) => m.parentUserId !== parentUserId))
      showToast(t('toastParentDisconnected'))
    } catch (e: unknown) {
      showToast(errorText(e), 'error')
    } finally {
      setDisconnecting(null)
    }
  }

  return {
    members,
    setMembers,
    canManageMembers,
    showAddChildren,
    openAddChildren,
    closeAddChildren,
    candidates,
    loadingCandidates,
    picked,
    togglePicked,
    childSearch,
    setChildSearch,
    addingChildren,
    addPicked,
    removingChild,
    removeChild,
    disconnecting,
    disconnectParent,
  }
}
