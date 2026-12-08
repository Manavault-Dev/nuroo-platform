'use client'

import { EmptyState, primaryButtonClass, secondaryButtonClass } from '@/components/ui/soft'
import { Skeleton, Toast } from './ui'
import { GroupCard } from './GroupCard'
import { Users, Plus, UserPlus, Loader2 } from 'lucide-react'
import { GroupPanelSection } from './GroupPanelSection'
import { AssignmentDetailSection } from './AssignmentDetailSection'
import { GroupFormModal } from './GroupFormModal'
import { AssignFromLibraryModal } from './AssignFromLibraryModal'
import { AddChildrenModal } from './AddChildrenModal'
import { InviteCodeModal } from './InviteCodeModal'
import { GradeModal } from './GradeModal'
import { LightboxSection } from './LightboxSection'
import { TaskPreviewModal } from './TaskPreviewModal'
import { useGroupsPage } from './useGroupsPage'

export default function GroupsPage() {
  const ctx = useGroupsPage()
  const {
    t,
    locale,
    loading,
    groups,
    orgId,
    toast,
    setToast,
    selectedGroup,
    setShowGroupModal,
    generatingInvite,
    canManageGroup,
    handleSelectGroup,
    handleDeleteGroup,
    resetGroupForm,
    openEditGroupModal,
    openAssignFromLibraryModal,
    handleCreateInvite,
  } = ctx

  // ─── Loading skeleton ─────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <Skeleton className="h-8 w-32 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52" />
          ))}
        </div>
      </div>
    )
  }

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Page header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-end">
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:shrink-0">
          <button
            onClick={handleCreateInvite}
            disabled={generatingInvite || !orgId}
            className={`${secondaryButtonClass} w-full disabled:opacity-50 sm:w-auto`}
          >
            {generatingInvite ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {t('invite')}
          </button>
          <button
            onClick={() => {
              resetGroupForm()
              setShowGroupModal(true)
            }}
            className={`${primaryButtonClass} w-full sm:w-auto`}
          >
            <Plus className="w-4 h-4" />
            {t('newGroup')}
          </button>
        </div>
      </div>

      {/* Groups grid */}
      {groups.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('noGroups')}
          hint={t('noGroupsHint')}
          action={
            <button
              onClick={() => {
                resetGroupForm()
                setShowGroupModal(true)
              }}
              className={primaryButtonClass}
            >
              <Plus className="w-4 h-4" />
              {t('createGroup')}
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              t={t}
              locale={locale}
              isSelected={selectedGroup?.id === group.id}
              canManage={canManageGroup(group)}
              onClick={() => handleSelectGroup(group)}
              onEdit={(e) => openEditGroupModal(group, e)}
              onDelete={(e) => handleDeleteGroup(group.id, e)}
              onAssign={(e) => {
                e.stopPropagation()
                handleSelectGroup(group).then(() => openAssignFromLibraryModal())
              }}
            />
          ))}
        </div>
      )}

      <GroupPanelSection ctx={ctx} />

      <AssignmentDetailSection ctx={ctx} />

      <GroupFormModal ctx={ctx} />

      <AssignFromLibraryModal ctx={ctx} />

      <AddChildrenModal ctx={ctx} />

      <InviteCodeModal ctx={ctx} />

      <GradeModal ctx={ctx} />

      <LightboxSection ctx={ctx} />

      <TaskPreviewModal ctx={ctx} />
    </div>
  )
}
