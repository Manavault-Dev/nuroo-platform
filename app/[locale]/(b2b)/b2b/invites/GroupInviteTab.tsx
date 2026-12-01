'use client'

import { ParentJoinLinkCard } from '@/components/b2b/ParentJoinLinkCard'
import { JoinRequestsPanel } from '@/components/b2b/JoinRequestsPanel'
import type { InvitesCtx } from './useInvitesPage'

export function GroupInviteTab({ ctx }: { ctx: InvitesCtx }) {
  const {
    activeTab,
    currentOrg,
    currentOrgId,
    isAdmin,
    joinRefresh,
    joinView,
    setJoinRefresh,
    setJoinView,
  } = ctx

  return (
    <>
      {activeTab === 'group' && currentOrgId && (
        <div className="space-y-6">
          <ParentJoinLinkCard
            orgId={currentOrgId}
            orgName={currentOrg?.orgName ?? ''}
            isAdmin={!!isAdmin}
            view={joinView}
            onChanged={setJoinView}
          />
          <JoinRequestsPanel
            orgId={currentOrgId}
            refreshKey={joinRefresh}
            onDecided={() => setJoinRefresh((n) => n + 1)}
          />
        </div>
      )}
    </>
  )
}
