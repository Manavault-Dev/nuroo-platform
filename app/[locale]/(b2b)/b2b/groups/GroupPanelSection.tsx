'use client'

import { Skeleton } from './ui'
import { AssignmentsTab } from './GroupAssignmentsTab'
import { MembersTab } from './MembersTab'
import { Users, Plus, Edit2, Trash2, X, UserPlus, UserCircle, ClipboardList } from 'lucide-react'
import type { GroupsCtx } from './useGroupsPage'

export function GroupPanelSection({ ctx }: { ctx: GroupsCtx }) {
  const {
    assignmentDetail,
    canManageGroup,
    canManageMembers,
    disconnectParent,
    disconnecting,
    groupAssignments,
    groupDetailLoading,
    groupPanelTab,
    handleDeleteAssignment,
    handleDeleteGroup,
    handleSelectAssignment,
    handleToggleAssignmentStatus,
    isOrgAdmin,
    locale,
    members,
    openAddChildren,
    openAssignFromLibraryModal,
    openEditGroupModal,
    prefetchAssignment,
    removeChild,
    removingChild,
    selectedGroup,
    setAssignmentDetail,
    setGroupPanelTab,
    setSelectedGroup,
    t,
  } = ctx

  return (
    <>
      {/* ── Group Panel ──────────────────────────────────────────────────── */}
      {selectedGroup && (
        <>
          <div
            className="fixed inset-0 bg-black/35 z-[52]"
            onClick={() => {
              setSelectedGroup(null)
              setAssignmentDetail(null)
            }}
          />
          <div className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white z-[60] shadow-2xl flex flex-col">
            {/* Panel header */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 shrink-0">
              <div
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: selectedGroup.color }}
              />
              <div className="flex-1 min-w-0">
                <h2 className="font-bold text-gray-900 truncate">{selectedGroup.name}</h2>
                {selectedGroup.ownerName && (
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <UserCircle className="w-3 h-3" />
                    {selectedGroup.ownerName}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1">
                {canManageGroup(selectedGroup) && (
                  <>
                    <button
                      onClick={(e) => openEditGroupModal(selectedGroup, e)}
                      className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => handleDeleteGroup(selectedGroup.id, e)}
                      className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setSelectedGroup(null)
                    setAssignmentDetail(null)
                  }}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Primary action */}
            {canManageGroup(selectedGroup) && (
              <div className="px-5 py-3 bg-primary-50/80 border-b border-primary-100 shrink-0">
                <button
                  onClick={() => openAssignFromLibraryModal()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-primary-600 rounded-xl hover:bg-primary-700 transition-all shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  {t('assignTask')}
                </button>
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center border-b border-gray-100 px-5 shrink-0">
              {[
                {
                  key: 'assignments' as const,
                  label: t('tabAssignments'),
                  count: groupAssignments.length,
                  icon: ClipboardList,
                },
                {
                  key: 'members' as const,
                  label: t('tabMembers'),
                  count: members.length,
                  icon: Users,
                },
              ].map(({ key, label, count, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setGroupPanelTab(key)}
                  className={`relative flex items-center gap-2 px-1 py-3.5 mr-6 text-sm font-medium transition-colors ${groupPanelTab === key ? 'text-gray-900' : 'text-gray-400 hover:text-gray-600'}`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                  {count > 0 && (
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${groupPanelTab === key ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-500'}`}
                    >
                      {count}
                    </span>
                  )}
                  {groupPanelTab === key && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-600 rounded-t-full" />
                  )}
                </button>
              ))}
              {groupPanelTab === 'members' && canManageMembers(selectedGroup) && (
                <button
                  type="button"
                  onClick={() => void openAddChildren()}
                  className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-gray-800 rounded-lg hover:bg-gray-900 transition-colors my-2"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {t('addChildren')}
                </button>
              )}
            </div>

            {/* Panel body */}
            <div className="flex-1 overflow-y-auto">
              {groupDetailLoading ? (
                <div className="p-5 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20" />
                  ))}
                </div>
              ) : groupPanelTab === 'assignments' ? (
                <AssignmentsTab
                  t={t}
                  locale={locale}
                  assignments={groupAssignments}
                  isOwner={canManageGroup(selectedGroup)}
                  selectedId={assignmentDetail?.id}
                  onSelect={handleSelectAssignment}
                  onPrefetch={prefetchAssignment}
                  onDelete={handleDeleteAssignment}
                  onToggleStatus={handleToggleAssignmentStatus}
                  onNew={() => openAssignFromLibraryModal()}
                />
              ) : (
                <MembersTab
                  t={t}
                  members={members}
                  selectedGroup={selectedGroup}
                  isOrgAdmin={isOrgAdmin}
                  canManage={canManageMembers(selectedGroup)}
                  removing={removingChild}
                  disconnecting={disconnecting}
                  onRemove={(child) => void removeChild(child)}
                  onDisconnect={(child) => void disconnectParent(child)}
                  onAdd={() => void openAddChildren()}
                />
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
