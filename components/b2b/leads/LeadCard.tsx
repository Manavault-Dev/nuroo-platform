'use client'

import { type Lead } from '@/lib/b2b/api'
import { Phone, GitBranch } from 'lucide-react'
import { KNOWN_SOURCES, LeadsT, formatShortDate } from '@/components/b2b/leads/leadsModel'

export function LeadCard({
  lead,
  branchName,
  isDragging,
  draggable,
  onDragStart,
  onDragEnd,
  onClick,
  t,
}: {
  lead: Lead
  branchName: string | null
  isDragging: boolean
  draggable: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onClick: () => void
  t: LeadsT
}) {
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={onClick}
      className={`bg-white border border-gray-200 rounded-xl p-3 shadow-sm hover:shadow-md hover:border-primary-300 transition-all cursor-pointer ${
        draggable ? 'active:cursor-grabbing' : ''
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <p className="font-medium text-sm text-gray-900 truncate">{lead.parentName}</p>
        <span className="text-[10px] text-gray-400 shrink-0">
          {formatShortDate(lead.createdAt)}
        </span>
      </div>
      {lead.childName && (
        <p className="text-xs text-gray-500 mb-1">
          {t('childPrefix')}: {lead.childName}
        </p>
      )}
      <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
        <Phone className="w-3 h-3 shrink-0" /> {lead.phone}
      </div>
      {lead.programInterest && (
        <p className="text-xs text-gray-500 truncate mb-1.5">{lead.programInterest}</p>
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        {branchName && (
          <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded-full inline-flex items-center gap-1">
            <GitBranch className="w-2.5 h-2.5" /> {branchName}
          </span>
        )}
        <span className="text-[10px] px-1.5 py-0.5 bg-primary-50 text-primary-600 rounded-full">
          {KNOWN_SOURCES.includes(lead.source) ? t(`sources.${lead.source}`) : lead.source}
        </span>
      </div>
    </div>
  )
}
