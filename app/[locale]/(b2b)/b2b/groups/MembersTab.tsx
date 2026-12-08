import { Users, Loader2, UserMinus, X } from 'lucide-react'
import type { Group, GroupChild, TimeT } from './types'
import { initials } from './utils'

/** The children of the group, each with its parent once one has connected. */
export function MembersTab({
  t,
  members,
  selectedGroup,
  isOrgAdmin,
  canManage,
  removing,
  disconnecting,
  onRemove,
  onDisconnect,
  onAdd,
}: {
  t: TimeT
  members: GroupChild[]
  selectedGroup: Group
  isOrgAdmin: boolean
  canManage: boolean
  removing: string | null
  disconnecting: string | null
  onRemove: (child: GroupChild) => void
  onDisconnect: (child: GroupChild) => void
  onAdd: () => void
}) {
  if (members.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-gray-50 flex items-center justify-center mb-3">
          <Users className="w-6 h-6 text-gray-300" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-gray-700 mb-1">{t('noMembers')}</p>
        <p className="text-xs text-gray-400 max-w-xs">{t('addChildrenToGroup')}</p>
        {canManage && (
          <button
            type="button"
            onClick={onAdd}
            className="mt-4 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            {t('addChildren')}
          </button>
        )}
      </div>
    )
  }

  const waiting = members.filter((m) => !m.parentUserId).length
  return (
    <div className="p-4 space-y-2.5">
      {waiting > 0 && (
        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          {t('membersWaitingParents', { count: waiting })}
        </p>
      )}
      <ul className="space-y-2">
        {members.map((child) => (
          <li
            key={child.childId}
            className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-3"
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
              style={{ backgroundColor: selectedGroup.color }}
              aria-hidden="true"
            >
              {initials(child.name || t('unnamed'))}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">
                {child.name || t('unnamed')}
                {child.age !== null && (
                  <span className="font-normal text-gray-400">
                    {' · '}
                    {t('childAge', { count: child.age })}
                  </span>
                )}
              </p>
              {child.parentUserId ? (
                <p className="text-xs text-gray-500 truncate">
                  {t('parentLine', { name: child.parentName || t('unnamed') })}
                </p>
              ) : (
                <p className="text-xs text-amber-700">{t('parentNotConnected')}</p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {isOrgAdmin && child.parentUserId && (
                <button
                  type="button"
                  onClick={() => onDisconnect(child)}
                  disabled={disconnecting === child.parentUserId}
                  aria-label={t('disconnectFromOrg')}
                  title={t('disconnectFromOrg')}
                  className="p-2 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors disabled:opacity-50"
                >
                  {disconnecting === child.parentUserId ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserMinus className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
              {canManage && (
                <button
                  type="button"
                  onClick={() => onRemove(child)}
                  disabled={removing === child.childId}
                  aria-label={t('removeFromGroup')}
                  title={t('removeFromGroup')}
                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                >
                  {removing === child.childId ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <X className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
