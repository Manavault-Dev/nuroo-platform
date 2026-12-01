'use client'

import { useEffect, useState, useCallback } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { useOpenFromQuery } from '@/lib/b2b/useOpenFromQuery'
import { apiClient } from '@/lib/b2b/api'
import type {
  Assignment,
  AssignmentDetail,
  ContentRoadmapItem,
  ContentTaskItem,
  Group,
  Parent,
  Submission,
} from './types'
import {
  mapAssignmentsFromHistory,
  mapConnectionsToParents,
  mapContentRoadmaps,
  mapContentTasks,
} from './mappers'
import { useAlert } from '@/components/ui/AlertDialog'

export function useGroupsPage() {
  const t = useTranslations('b2b.pages.groups')
  const tAssign = useTranslations('b2b.pages.assignments')
  const locale = useLocale()
  const router = useRouter()
  const { profile, orgId: resolvedOrgId, isAdmin, isLoading: authLoading } = usePageAuth()

  const [loading, setLoading] = useState(true)
  const [groups, setGroups] = useState<Group[]>([])
  const [orgId, setOrgId] = useState<string | null>(null)
  const isOrgAdmin = isAdmin
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const { confirm } = useAlert()

  // Group panel (right drawer)
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null)
  const [groupParents, setGroupParents] = useState<Parent[]>([])
  const [groupAssignments, setGroupAssignments] = useState<Assignment[]>([])
  const [groupDetailLoading, setGroupDetailLoading] = useState(false)
  const [groupPanelTab, setGroupPanelTab] = useState<'assignments' | 'members'>('assignments')

  // Task preview modal (inside assignment detail)
  const [previewTaskData, setPreviewTaskData] = useState<any | null>(null)
  const [previewTaskLoading, setPreviewTaskLoading] = useState(false)

  // Assignment detail (full-screen overlay)
  const [assignmentDetail, setAssignmentDetail] = useState<AssignmentDetail | null>(null)
  const [assignmentDetailLoading, setAssignmentDetailLoading] = useState(false)
  const [submissionFilter, setSubmissionFilter] = useState<
    'all' | 'pending' | 'submitted' | 'graded'
  >('all')

  // Roadmap accordion (expanded ids in assignment detail)
  const [expandedRoadmapIds, setExpandedRoadmapIds] = useState<Set<string>>(new Set())

  // Grade modal
  const [gradeTarget, setGradeTarget] = useState<Submission | null>(null)
  const [gradeValue, setGradeValue] = useState<'approved' | 'needs_revision'>('approved')
  const [feedbackInput, setFeedbackInput] = useState('')
  const [submittingGrade, setSubmittingGrade] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  // Group form modal
  const [showGroupModal, setShowGroupModal] = useState(false)
  // The dashboard's "Create group" lands here with the form already open.
  useOpenFromQuery('new', () => {
    resetGroupForm()
    setShowGroupModal(true)
  })
  const [editingGroup, setEditingGroup] = useState<Group | null>(null)
  const [groupName, setGroupName] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  const [groupColor, setGroupColor] = useState('#6366f1')
  const [savingGroup, setSavingGroup] = useState(false)

  // Assign from library modal
  const [showAssignmentModal, setShowAssignmentModal] = useState(false)
  const [contentTaskLibrary, setContentTaskLibrary] = useState<ContentTaskItem[]>([])
  const [contentRoadmapLibrary, setContentRoadmapLibrary] = useState<ContentRoadmapItem[]>([])
  const [loadingLibrary, setLoadingLibrary] = useState(false)
  const [selectedContentIds, setSelectedContentIds] = useState<Set<string>>(new Set())
  const [selectedRoadmapIds, setSelectedRoadmapIds] = useState<Set<string>>(new Set())
  const [assignDueDate, setAssignDueDate] = useState('')
  const [creatingAssignment, setCreatingAssignment] = useState(false)
  const [assignmentMode, setAssignmentMode] = useState<'library' | 'new'>('library')
  const [newTaskFormData, setNewTaskFormData] = useState<Record<string, unknown>>({})
  const [newTaskMediaFile, setNewTaskMediaFile] = useState<File | null>(null)
  const [newTaskUploadProgress, setNewTaskUploadProgress] = useState(0)

  // Parent management
  const [showAddParentModal, setShowAddParentModal] = useState(false)
  const [availableParents, setAvailableParents] = useState<Parent[]>([])
  const [selectedParentId, setSelectedParentId] = useState('')
  const [parentSearchQuery, setParentSearchQuery] = useState('')
  const [loadingParents, setLoadingParents] = useState(false)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)

  // Invite
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const [generatingInvite, setGeneratingInvite] = useState(false)
  const [copiedInvite, setCopiedInvite] = useState(false)

  const showToast = (message: string, type: 'success' | 'error' = 'success') =>
    setToast({ message, type })

  const canManageGroup = useCallback(
    (group: Group | null | undefined) => {
      if (!group) return false
      return !group.ownerId || group.ownerId === profile?.uid
    },
    [profile?.uid]
  )

  // ─── Auth ───────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!authLoading && !profile) {
      router.push('/b2b/login')
      return
    }
    if (!authLoading && profile && resolvedOrgId) {
      setOrgId(resolvedOrgId)
      loadGroups(resolvedOrgId).finally(() => setLoading(false))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, profile, resolvedOrgId, router])

  const loadGroups = async (oid: string) => {
    try {
      const data = await apiClient.getGroups(oid)
      setGroups(data.groups || [])
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorLoadGroups'), 'error')
    }
  }

  // ─── Group panel ────────────────────────────────────────────────────────────

  const handleSelectGroup = useCallback(
    async (group: Group) => {
      if (!orgId) return
      setSelectedGroup(group)
      setGroupPanelTab('assignments')
      setGroupDetailLoading(true)
      setGroupParents([])
      setGroupAssignments([])
      setAssignmentDetail(null)
      try {
        const [detailData, historyData] = await Promise.all([
          apiClient.getGroup(orgId, group.id, group.ownerId),
          apiClient
            .getGroupAssignments(orgId, group.id, group.ownerId)
            .catch(() => ({ assignments: [] })),
        ])
        setGroupParents(detailData.group?.parents || [])
        const raw = historyData.assignments || []
        const mapped = mapAssignmentsFromHistory(raw, t('assignmentDefaultTitle'))
        setGroupAssignments(mapped)

        // Sync the group card with live assignment data so it never shows
        // stale titles. Use assignment-level titles (matching the panel list)
        // rather than individual task titles from inside each assignment.
        const liveSummary = {
          lastAssignedAt: mapped[0]?.assignedAt ?? null,
          lastAssignedTaskTitles: mapped.length > 0 ? mapped.slice(0, 3).map((a) => a.title) : null,
        }
        setGroups((prev) => prev.map((g) => (g.id === group.id ? { ...g, ...liveSummary } : g)))
        setSelectedGroup((prev) => (prev ? { ...prev, ...liveSummary } : prev))
      } catch (e: unknown) {
        showToast(e instanceof Error ? e.message : t('errorLoadGroup'), 'error')
      } finally {
        setGroupDetailLoading(false)
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [orgId, t]
  )

  // ─── Task preview inside assignment detail ─────────────────────────────────

  const handlePreviewTask = useCallback(
    async (taskId: string) => {
      if (!orgId) return
      setPreviewTaskLoading(true)
      setPreviewTaskData(null)
      try {
        const res = await apiClient.getOrgContentTask(orgId, taskId)
        setPreviewTaskData(res.task ?? null)
      } catch {
        // silently ignore — if task not found just don't open modal
      } finally {
        setPreviewTaskLoading(false)
      }
    },
    [orgId]
  )

  // ─── Assignment detail ──────────────────────────────────────────────────────

  const handleSelectAssignment = useCallback(
    async (assignment: Assignment) => {
      if (!orgId || !selectedGroup) return
      setAssignmentDetailLoading(true)
      setAssignmentDetail(null)
      setSubmissionFilter('all')
      setExpandedRoadmapIds(new Set())
      try {
        const detailRes = await apiClient.getGroupAssignment(
          orgId,
          selectedGroup.id,
          assignment.id,
          selectedGroup.ownerId
        )
        setAssignmentDetail(detailRes.assignment as AssignmentDetail)
      } catch (e: unknown) {
        showToast(e instanceof Error ? e.message : t('errorLoadAssignment'), 'error')
      } finally {
        setAssignmentDetailLoading(false)
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [orgId, selectedGroup, t]
  )

  const prefetchAssignment = useCallback(
    (assignment: Assignment) => {
      if (!orgId || !selectedGroup) return
      apiClient
        .getGroupAssignment(orgId, selectedGroup.id, assignment.id, selectedGroup.ownerId)
        .catch(() => undefined)
    },
    [orgId, selectedGroup]
  )

  // ─── Group CRUD ─────────────────────────────────────────────────────────────

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId || !groupName.trim()) return
    setSavingGroup(true)
    try {
      if (editingGroup) {
        await apiClient.updateGroup(orgId, editingGroup.id, {
          name: groupName.trim(),
          description: groupDescription.trim() || undefined,
          color: groupColor,
        })
        showToast(t('toastGroupUpdated'))
      } else {
        await apiClient.createGroup(
          orgId,
          groupName.trim(),
          groupDescription.trim() || undefined,
          groupColor
        )
        showToast(t('toastGroupCreated'))
      }
      await loadGroups(orgId)
      setShowGroupModal(false)
      resetGroupForm()
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    } finally {
      setSavingGroup(false)
    }
  }

  const handleDeleteGroup = async (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!orgId) return
    const confirmed = await confirm(t('confirmDeleteGroup'))
    if (!confirmed) return
    try {
      await apiClient.deleteGroup(orgId, groupId)
      if (selectedGroup?.id === groupId) setSelectedGroup(null)
      setGroups((prev) => prev.filter((g) => g.id !== groupId))
      showToast(t('toastGroupDeleted'))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    }
  }

  const resetGroupForm = () => {
    setEditingGroup(null)
    setGroupName('')
    setGroupDescription('')
    setGroupColor('#6366f1')
  }
  const openEditGroupModal = (group: Group, e: React.MouseEvent) => {
    e.stopPropagation()
    setEditingGroup(group)
    setGroupName(group.name)
    setGroupDescription(group.description || '')
    setGroupColor(group.color)
    setShowGroupModal(true)
  }

  // ─── Assignment CRUD ─────────────────────────────────────────────────────────

  const openAssignFromLibraryModal = async () => {
    if (!orgId) return
    setShowAssignmentModal(true)
    setAssignmentMode('library')
    setSelectedContentIds(new Set())
    setSelectedRoadmapIds(new Set())
    setAssignDueDate('')
    setNewTaskFormData({})
    setNewTaskMediaFile(null)
    setNewTaskUploadProgress(0)
    setLoadingLibrary(true)
    try {
      const [tasksRes, roadmapsRes] = await Promise.all([
        apiClient.getOrgContentTasks(orgId),
        apiClient.getOrgContentRoadmaps(orgId),
      ])
      setContentTaskLibrary(mapContentTasks(tasksRes.tasks || []))
      setContentRoadmapLibrary(mapContentRoadmaps(roadmapsRes.roadmaps || [], t('noName')))
    } catch {
      showToast(t('errorLibrary'), 'error')
    } finally {
      setLoadingLibrary(false)
    }
  }

  const handleAssignFromLibrary = async (e: React.FormEvent) => {
    e.preventDefault()
    let taskIds = Array.from(selectedContentIds)
    const roadmapIds = assignmentMode === 'new' ? [] : Array.from(selectedRoadmapIds)
    if (!orgId || !selectedGroup) return
    if (assignmentMode === 'library' && taskIds.length === 0 && roadmapIds.length === 0) return
    if (assignmentMode === 'new' && !(newTaskFormData.title as string | undefined)?.trim()) return
    if (totalChildren === 0) {
      showToast(t('errorNoChildrenInGroup'), 'error')
      return
    }
    if (assignmentMode === 'library' && totalTasksToAssign === 0) {
      showToast(t('errorNoValidTasks'), 'error')
      return
    }
    setCreatingAssignment(true)
    try {
      if (assignmentMode === 'new') {
        const taskPayload = {
          title: ((newTaskFormData.title as string) || '').trim(),
          description: (newTaskFormData.description as string | undefined)?.trim() || undefined,
          category: newTaskFormData.category as string | undefined,
          difficulty: newTaskFormData.difficulty as 'easy' | 'medium' | 'hard' | undefined,
          estimatedDuration: newTaskFormData.estimatedDuration as number | undefined,
          ageRange: newTaskFormData.ageRange as { min: number; max: number } | undefined,
          instructions: newTaskFormData.instructions as string[] | undefined,
          parentTip: (newTaskFormData.parentTip as string) || undefined,
          expectedResult: (newTaskFormData.expectedResult as string) || undefined,
          videoUrl: (newTaskFormData.videoUrl as string) || undefined,
          imageUrl: (newTaskFormData.imageUrl as string) || undefined,
        }
        setNewTaskUploadProgress(newTaskMediaFile ? 10 : 0)
        const created = newTaskMediaFile
          ? await apiClient.uploadOrgTaskMedia(orgId, newTaskMediaFile, taskPayload)
          : await apiClient.createOrgContentTask(orgId, taskPayload)
        setNewTaskUploadProgress(newTaskMediaFile ? 100 : 0)
        const createdTaskId = created.task?.id
        if (!createdTaskId) throw new Error(t('errorCreateTask'))
        taskIds = [createdTaskId]
      }

      await apiClient.assignGroupTasks(
        orgId,
        selectedGroup.id,
        taskIds,
        assignDueDate || null,
        selectedGroup.ownerId,
        roadmapIds
      )
      const parts: string[] = []
      if (taskIds.length > 0) parts.push(t('partTasks', { n: taskIds.length }))
      if (roadmapIds.length > 0) parts.push(t('partPrograms', { n: roadmapIds.length }))
      showToast(
        parts.length
          ? t('toastAssigned', {
              details: parts.join(', '),
              count: taskIds.length + roadmapIds.length,
            })
          : t('toastAssignedCount', { count: taskIds.length + roadmapIds.length })
      )
      setShowAssignmentModal(false)
      setAssignmentMode('library')
      setSelectedContentIds(new Set())
      setSelectedRoadmapIds(new Set())
      setAssignDueDate('')
      setNewTaskFormData({})
      setNewTaskMediaFile(null)
      setNewTaskUploadProgress(0)
      await handleSelectGroup(selectedGroup)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorAssign'), 'error')
    } finally {
      setCreatingAssignment(false)
    }
  }

  const toggleContentId = (id: string) => {
    setSelectedContentIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleRoadmapId = (id: string) => {
    setSelectedRoadmapIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const totalChildren = groupParents.reduce((acc, p) => acc + p.children.length, 0)

  const totalTasksToAssign = (() => {
    let n = selectedContentIds.size
    for (const roadmapId of selectedRoadmapIds) {
      const r = contentRoadmapLibrary.find((x) => x.id === roadmapId)
      if (r?.taskIds?.length) n += r.taskIds.length
    }
    return n
  })()
  const hasSelection = selectedContentIds.size > 0 || selectedRoadmapIds.size > 0
  const libraryEmpty = contentTaskLibrary.length === 0 && contentRoadmapLibrary.length === 0
  const canSubmitAssignment =
    !creatingAssignment &&
    totalChildren > 0 &&
    (assignmentMode === 'new'
      ? ((newTaskFormData.title as string | undefined)?.trim().length ?? 0) > 0
      : hasSelection && totalTasksToAssign > 0)

  const handleDeleteAssignment = async (a: Assignment) => {
    if (!orgId || !selectedGroup) return
    const confirmedDeleteAssignment = await confirm(
      t('confirmDeleteAssignment', { title: a.title })
    )
    if (!confirmedDeleteAssignment) return
    try {
      await apiClient.deleteGroupAssignment(orgId, selectedGroup.id, a.id)
      const remainingAssignments = groupAssignments.filter((x) => x.id !== a.id)
      // Use assignment titles (matching the panel) — not internal task titles.
      // Do NOT call loadGroups() here: the backend doesn't update
      // lastAssignedTaskTitles on delete, so re-fetching would overwrite the
      // correct local state with stale data.
      const nextGroupSummary = {
        lastAssignedAt: remainingAssignments[0]?.assignedAt ?? null,
        lastAssignedTaskTitles:
          remainingAssignments.length > 0
            ? remainingAssignments.slice(0, 3).map((x) => x.title)
            : null,
      }

      setGroupAssignments(remainingAssignments)
      setGroups((prev) =>
        prev.map((group) =>
          group.id === selectedGroup.id ? { ...group, ...nextGroupSummary } : group
        )
      )
      setSelectedGroup((prev) => (prev ? { ...prev, ...nextGroupSummary } : prev))
      if (assignmentDetail?.id === a.id) setAssignmentDetail(null)
      showToast(t('toastAssignmentDeleted'))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    }
  }

  const handleToggleAssignmentStatus = async (a: Assignment) => {
    if (!orgId || !selectedGroup) return
    const newStatus = a.status === 'active' ? 'closed' : 'active'
    try {
      await apiClient.updateGroupAssignment(orgId, selectedGroup.id, a.id, { status: newStatus })
      setGroupAssignments((prev) =>
        prev.map((x) => (x.id === a.id ? { ...x, status: newStatus } : x))
      )
      if (assignmentDetail?.id === a.id)
        setAssignmentDetail((prev) => (prev ? { ...prev, status: newStatus } : prev))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    }
  }

  // ─── Grading ─────────────────────────────────────────────────────────────────

  const handleSubmitGrade = async () => {
    if (!orgId || !selectedGroup || !assignmentDetail || !gradeTarget) return
    setSubmittingGrade(true)
    try {
      await apiClient.reviewSubmission(
        orgId,
        selectedGroup.id,
        assignmentDetail.id,
        gradeTarget.childId,
        {
          grade: gradeValue,
          feedback: feedbackInput.trim() || undefined,
        }
      )
      setAssignmentDetail((prev) =>
        prev
          ? {
              ...prev,
              submissions: prev.submissions.map((s) =>
                s.childId === gradeTarget.childId
                  ? {
                      ...s,
                      grade: gradeValue,
                      feedback: feedbackInput.trim() || null,
                      status: 'graded',
                    }
                  : s
              ),
            }
          : prev
      )
      showToast(gradeValue === 'approved' ? t('toastWorkApproved') : t('toastSentForRevision'))
      setGradeTarget(null)
      setGradeValue('approved')
      setFeedbackInput('')
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    } finally {
      setSubmittingGrade(false)
    }
  }

  // ─── Parent management ────────────────────────────────────────────────────────

  const handleOpenAddParent = async () => {
    if (!orgId) return
    setLoadingParents(true)
    try {
      const data = await apiClient.getConnections(orgId)
      setAvailableParents(mapConnectionsToParents(data.connections || [], t('unnamed')))
      setShowAddParentModal(true)
      setParentSearchQuery('')
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorLoadParents'), 'error')
    } finally {
      setLoadingParents(false)
    }
  }

  const handleAddParent = async () => {
    if (!orgId || !selectedGroup || !selectedParentId) return
    try {
      await apiClient.addParentToGroup(orgId, selectedGroup.id, selectedParentId)
      await handleSelectGroup(selectedGroup)
      setShowAddParentModal(false)
      setSelectedParentId('')
      setParentSearchQuery('')
      showToast(t('toastParentAdded'))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    }
  }

  const handleRemoveParent = async (parentUserId: string) => {
    if (!orgId || !selectedGroup) return
    const confirmedRemoveParent = await confirm(t('confirmRemoveParent'))
    if (!confirmedRemoveParent) return
    try {
      await apiClient.removeParentFromGroup(orgId, selectedGroup.id, parentUserId)
      setGroupParents((prev) => prev.filter((p) => p.parentUserId !== parentUserId))
      showToast(t('toastParentRemoved'))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    }
  }

  const handleDisconnect = async (parentUserId: string) => {
    if (!orgId || !isOrgAdmin) return
    const confirmedDisconnect = await confirm(t('confirmDisconnectParent'))
    if (!confirmedDisconnect) return
    setDisconnecting(parentUserId)
    try {
      await apiClient.disconnectParent(orgId, parentUserId)
      setGroupParents((prev) => prev.filter((p) => p.parentUserId !== parentUserId))
      showToast(t('toastParentDisconnected'))
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    } finally {
      setDisconnecting(null)
    }
  }

  const handleCreateInvite = async () => {
    if (!orgId) return
    setGeneratingInvite(true)
    try {
      const result = await apiClient.createParentInvite(orgId)
      setInviteCode(result.inviteCode)
      setShowInviteModal(true)
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : t('errorGeneric'), 'error')
    } finally {
      setGeneratingInvite(false)
    }
  }

  return {
    t,
    tAssign,
    locale,
    router,
    profile,
    resolvedOrgId,
    isAdmin,
    authLoading,
    loading,
    setLoading,
    groups,
    setGroups,
    orgId,
    setOrgId,
    isOrgAdmin,
    toast,
    setToast,
    confirm,
    selectedGroup,
    setSelectedGroup,
    groupParents,
    setGroupParents,
    groupAssignments,
    setGroupAssignments,
    groupDetailLoading,
    setGroupDetailLoading,
    groupPanelTab,
    setGroupPanelTab,
    previewTaskData,
    setPreviewTaskData,
    previewTaskLoading,
    setPreviewTaskLoading,
    assignmentDetail,
    setAssignmentDetail,
    assignmentDetailLoading,
    setAssignmentDetailLoading,
    submissionFilter,
    setSubmissionFilter,
    expandedRoadmapIds,
    setExpandedRoadmapIds,
    gradeTarget,
    setGradeTarget,
    gradeValue,
    setGradeValue,
    feedbackInput,
    setFeedbackInput,
    submittingGrade,
    setSubmittingGrade,
    lightboxUrl,
    setLightboxUrl,
    showGroupModal,
    setShowGroupModal,
    editingGroup,
    setEditingGroup,
    groupName,
    setGroupName,
    groupDescription,
    setGroupDescription,
    groupColor,
    setGroupColor,
    savingGroup,
    setSavingGroup,
    showAssignmentModal,
    setShowAssignmentModal,
    contentTaskLibrary,
    setContentTaskLibrary,
    contentRoadmapLibrary,
    setContentRoadmapLibrary,
    loadingLibrary,
    setLoadingLibrary,
    selectedContentIds,
    setSelectedContentIds,
    selectedRoadmapIds,
    setSelectedRoadmapIds,
    assignDueDate,
    setAssignDueDate,
    creatingAssignment,
    setCreatingAssignment,
    assignmentMode,
    setAssignmentMode,
    newTaskFormData,
    setNewTaskFormData,
    newTaskMediaFile,
    setNewTaskMediaFile,
    newTaskUploadProgress,
    setNewTaskUploadProgress,
    showAddParentModal,
    setShowAddParentModal,
    availableParents,
    setAvailableParents,
    selectedParentId,
    setSelectedParentId,
    parentSearchQuery,
    setParentSearchQuery,
    loadingParents,
    setLoadingParents,
    disconnecting,
    setDisconnecting,
    showInviteModal,
    setShowInviteModal,
    inviteCode,
    setInviteCode,
    generatingInvite,
    setGeneratingInvite,
    copiedInvite,
    setCopiedInvite,
    showToast,
    canManageGroup,
    loadGroups,
    handleSelectGroup,
    handlePreviewTask,
    handleSelectAssignment,
    prefetchAssignment,
    handleSaveGroup,
    handleDeleteGroup,
    resetGroupForm,
    openEditGroupModal,
    openAssignFromLibraryModal,
    handleAssignFromLibrary,
    toggleContentId,
    toggleRoadmapId,
    totalChildren,
    totalTasksToAssign,
    hasSelection,
    libraryEmpty,
    canSubmitAssignment,
    handleDeleteAssignment,
    handleToggleAssignmentStatus,
    handleSubmitGrade,
    handleOpenAddParent,
    handleAddParent,
    handleRemoveParent,
    handleDisconnect,
    handleCreateInvite,
  }
}

export type GroupsCtx = ReturnType<typeof useGroupsPage>
