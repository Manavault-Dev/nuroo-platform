'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import {
  apiClient,
  type Branch,
  type Lead,
  type LeadBranchStat,
  type LeadStatus,
} from '@/lib/b2b/api'
import { PageSpinner } from '@/components/ui/Spinner'
import { useAlert } from '@/components/ui/AlertDialog'
import { GitBranch, Plus, TrendingUp, Users } from 'lucide-react'
import { LeadsT, STATUS_COLUMN_IDS } from '@/components/b2b/leads/leadsModel'
import { LeadCard } from '@/components/b2b/leads/LeadCard'
import { LeadModal } from '@/components/b2b/leads/LeadModal'
import { NewLeadModal } from '@/components/b2b/leads/NewLeadModal'

/** `embedded`: shown inside another page (a tab), which already has the page padding. */
export function LeadsBoard({ embedded = false }: { embedded?: boolean }) {
  const t = useTranslations('b2b.pages.leads') as LeadsT
  const { orgId, isAdmin, isLoading } = usePageAuth()
  const { alert } = useAlert()

  const [leads, setLeads] = useState<Lead[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [analytics, setAnalytics] = useState<{
    total: number
    conversionRate: number
    byBranch: LeadBranchStat[]
  } | null>(null)
  const [branchFilter, setBranchFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [newLeadOpen, setNewLeadOpen] = useState(false)
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null)

  const dragLeadId = useRef<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<LeadStatus | null>(null)

  const load = useCallback(
    async (oid: string) => {
      setLoading(true)
      try {
        const [leadsRes, branchesRes, analyticsRes] = await Promise.all([
          apiClient.getLeads(oid, branchFilter ? { branchId: branchFilter } : undefined),
          apiClient.getBranches(oid).catch(() => ({ branches: [] as Branch[] })),
          apiClient.getLeadsAnalytics(oid).catch(() => null),
        ])
        setLeads(leadsRes.leads ?? [])
        setBranches(branchesRes.branches ?? [])
        if (analyticsRes) {
          setAnalytics({
            total: analyticsRes.total,
            conversionRate: analyticsRes.conversionRate,
            byBranch: analyticsRes.byBranch,
          })
        }
      } catch (err) {
        alert(err instanceof Error ? err.message : t('loadFailed'), { type: 'error' })
      } finally {
        setLoading(false)
      }
    },
    [branchFilter, alert, t]
  )

  useEffect(() => {
    if (orgId) load(orgId)
  }, [orgId, load])

  const branchName = (branchId: string | null) =>
    branches.find((b) => b.id === branchId)?.name ?? null

  const handleStatusChange = async (leadId: string, status: LeadStatus) => {
    if (!orgId) return
    const prev = leads
    setLeads((p) => p.map((l) => (l.id === leadId ? { ...l, status } : l)))
    try {
      await apiClient.updateLead(orgId, leadId, { status })
      apiClient.getLeadsAnalytics(orgId).then((res) =>
        setAnalytics({
          total: res.total,
          conversionRate: res.conversionRate,
          byBranch: res.byBranch,
        })
      )
    } catch (err) {
      setLeads(prev)
      alert(err instanceof Error ? err.message : t('statusChangeFailed'), { type: 'error' })
    }
  }

  const handleDrop = (status: LeadStatus) => {
    const leadId = dragLeadId.current
    dragLeadId.current = null
    setDragOverStatus(null)
    if (!leadId) return
    const lead = leads.find((l) => l.id === leadId)
    if (!lead || lead.status === status) return
    handleStatusChange(leadId, status)
  }

  const handleSaveLead = async (
    leadId: string,
    data: { status: LeadStatus; branchId: string | null; notes: string | null }
  ) => {
    if (!orgId) return
    await apiClient.updateLead(orgId, leadId, data)
    setLeads((p) => p.map((l) => (l.id === leadId ? { ...l, ...data } : l)))
    setSelectedLead(null)
    load(orgId)
  }

  const handleDeleteLead = async (leadId: string) => {
    if (!orgId) return
    await apiClient.deleteLead(orgId, leadId)
    setLeads((p) => p.filter((l) => l.id !== leadId))
    setSelectedLead(null)
    apiClient
      .getLeadsAnalytics(orgId)
      .then((res) =>
        setAnalytics({
          total: res.total,
          conversionRate: res.conversionRate,
          byBranch: res.byBranch,
        })
      )
      .catch(() => undefined)
  }

  const handleCreateLead = async (data: {
    branchId?: string
    parentName: string
    phone: string
    email?: string
    childName?: string
    programInterest?: string
    notes?: string
  }) => {
    if (!orgId) return
    await apiClient.createLead(orgId, data)
    setNewLeadOpen(false)
    load(orgId)
  }

  if (isLoading || loading) return <PageSpinner />

  return (
    <div className={embedded ? '' : 'p-4 sm:p-6 lg:p-8'}>
      {isAdmin && (
        <div className="mb-6 flex justify-end">
          <button
            onClick={() => setNewLeadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 hover:bg-primary-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> {t('addLead')}
          </button>
        </div>
      )}

      {/* Analytics strip */}
      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
              <Users className="w-3.5 h-3.5" /> {t('totalLeads')}
            </div>
            <p className="text-xl font-bold text-gray-900">{analytics.total}</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
              <TrendingUp className="w-3.5 h-3.5" /> {t('conversionRate')}
            </div>
            <p className="text-xl font-bold text-gray-900">{analytics.conversionRate}%</p>
          </div>
          {analytics.byBranch.slice(0, 2).map((b) => (
            <div
              key={b.branchId ?? '__none__'}
              className="bg-white border border-gray-200 rounded-xl p-4"
            >
              <div className="flex items-center gap-2 text-gray-400 text-xs mb-1 truncate">
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{b.branchName}</span>
              </div>
              <p className="text-xl font-bold text-gray-900">
                {b.total}{' '}
                <span className="text-xs font-normal text-gray-400">· {b.conversionRate}%</span>
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Branch filter */}
      {branches.length > 1 && (
        <div className="mb-4 flex items-center gap-2">
          <span className="text-sm text-gray-500">{t('branchLabel')}</span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="border border-gray-300 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
          >
            <option value="">{t('allBranches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Kanban board */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {STATUS_COLUMN_IDS.map((col) => {
          const colLeads = leads.filter((l) => l.status === col.id)
          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                if (!dragLeadId.current) return
                e.preventDefault()
                if (dragOverStatus !== col.id) setDragOverStatus(col.id)
              }}
              onDrop={(e) => {
                e.preventDefault()
                handleDrop(col.id)
              }}
              className={`rounded-xl p-3 bg-gray-50 border-2 border-dashed min-h-[200px] transition-colors ${
                dragOverStatus === col.id
                  ? 'border-primary-400 bg-primary-50/50'
                  : 'border-transparent'
              }`}
            >
              <div className="flex items-center gap-2 mb-3">
                <span className={`w-2 h-2 rounded-full ${col.accent}`} />
                <h3 className="text-sm font-semibold text-gray-700">{t(`statuses.${col.id}`)}</h3>
                <span className="text-xs text-gray-400 ml-auto">{colLeads.length}</span>
              </div>
              <div className="space-y-2">
                {colLeads.map((lead) => (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    branchName={branchName(lead.branchId)}
                    isDragging={dragLeadId.current === lead.id}
                    draggable={isAdmin}
                    onDragStart={() => {
                      dragLeadId.current = lead.id
                    }}
                    onDragEnd={() => {
                      dragLeadId.current = null
                      setDragOverStatus(null)
                    }}
                    onClick={() => setSelectedLead(lead)}
                    t={t}
                  />
                ))}
                {colLeads.length === 0 && (
                  <p className="text-xs text-gray-300 text-center py-6">{t('empty')}</p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {newLeadOpen && (
        <NewLeadModal
          branches={branches}
          onSave={handleCreateLead}
          onClose={() => setNewLeadOpen(false)}
          t={t}
        />
      )}
      {selectedLead && (
        <LeadModal
          lead={selectedLead}
          branches={branches}
          onSave={handleSaveLead}
          onDelete={handleDeleteLead}
          onClose={() => setSelectedLead(null)}
          t={t}
        />
      )}
    </div>
  )
}
