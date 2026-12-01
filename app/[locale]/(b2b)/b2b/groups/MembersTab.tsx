import { Users, Trash2, Loader2, UserMinus } from 'lucide-react'
import type { Group, Parent, TimeT } from './types'
import { initials } from './utils'

export function MembersTab({
  t,
  parents,
  selectedGroup,
  isOrgAdmin,
  canManage,
  disconnecting,
  onRemove,
  onDisconnect,
}: {
  t: TimeT
  parents: Parent[]
  selectedGroup: Group
  isOrgAdmin: boolean
  canManage: boolean
  disconnecting: string | null
  onRemove: (id: string) => void
  onDisconnect: (id: string) => void
}) {
  if (parents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-gray-50 flex items-center justify-center mb-3">
          <Users className="w-6 h-6 text-gray-300" />
        </div>
        <p className="text-sm font-medium text-gray-700 mb-1">{t('noMembers')}</p>
        <p className="text-xs text-gray-400">{t('addParentsToGroup')}</p>
      </div>
    )
  }
  return (
    <div className="p-4 space-y-3">
      {parents.map((parent) => (
        <div key={parent.parentUserId} className="bg-gray-50 rounded-xl p-4 border border-gray-100">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
              style={{ backgroundColor: selectedGroup.color }}
            >
              {initials(parent.name)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{parent.name}</p>
              {parent.email && <p className="text-xs text-gray-400 truncate">{parent.email}</p>}
              {parent.children.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parent.children.map((child) => (
                    <span
                      key={child.id}
                      className="text-xs bg-white border border-gray-200 text-gray-600 px-2 py-0.5 rounded-full"
                    >
                      {child.name}
                      {child.age ? `, ${child.age}` : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canManage && (
                <button
                  onClick={() => onRemove(parent.parentUserId)}
                  className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  title={t('removeFromGroup')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              {isOrgAdmin && (
                <button
                  onClick={() => onDisconnect(parent.parentUserId)}
                  disabled={disconnecting === parent.parentUserId}
                  className="p-1.5 text-gray-400 hover:text-orange-500 hover:bg-orange-50 rounded-lg transition-colors disabled:opacity-50"
                  title={t('disconnectFromOrg')}
                >
                  {disconnecting === parent.parentUserId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserMinus className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
