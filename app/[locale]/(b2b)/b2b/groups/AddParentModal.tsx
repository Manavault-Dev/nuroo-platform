'use client'

import { Modal, ModalBody } from '@/components/ui/Modal'
import { X, Loader2 } from 'lucide-react'
import { inputClass, labelClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import type { GroupsCtx } from './useGroupsPage'

export function AddParentModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    availableParents,
    groupParents,
    handleAddParent,
    loadingParents,
    parentSearchQuery,
    selectedGroup,
    selectedParentId,
    setParentSearchQuery,
    setSelectedParentId,
    setShowAddParentModal,
    showAddParentModal,
    t,
  } = ctx

  return (
    <>
      {/* ── Add Parent Modal ─────────────────────────────────────────────── */}
      {showAddParentModal && selectedGroup && (
        <Modal
          onClose={() => {
            setShowAddParentModal(false)
            setSelectedParentId('')
            setParentSearchQuery('')
          }}
          layer="z-[70]"
        >
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-gray-900">{t('addParticipant')}</h2>
              <button
                onClick={() => {
                  setShowAddParentModal(false)
                  setSelectedParentId('')
                  setParentSearchQuery('')
                }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {loadingParents ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
              </div>
            ) : (
              <>
                {(() => {
                  const selectableParents = availableParents.filter(
                    (p) => !groupParents.some((gp) => gp.parentUserId === p.parentUserId)
                  )
                  const query = parentSearchQuery.trim().toLowerCase()
                  const filteredParents = query
                    ? selectableParents.filter((p) => {
                        const name = p.name?.toLowerCase() || ''
                        const email = p.email?.toLowerCase() || ''
                        return name.includes(query) || email.includes(query)
                      })
                    : selectableParents

                  return (
                    <>
                      <div className="mb-3">
                        <label className={labelClass}>{t('selectParent')}</label>
                        <input
                          type="text"
                          value={parentSearchQuery}
                          onChange={(e) => setParentSearchQuery(e.target.value)}
                          placeholder={t('parentSearchPlaceholder')}
                          className={inputClass}
                        />
                      </div>

                      <div className="mb-5">
                        <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white">
                          {filteredParents.length === 0 ? (
                            <div className="px-4 py-6 text-center text-sm text-gray-400">
                              {t('noParentsFound')}
                            </div>
                          ) : (
                            filteredParents.map((p) => {
                              const selected = selectedParentId === p.parentUserId
                              return (
                                <button
                                  key={p.parentUserId}
                                  type="button"
                                  onClick={() => setSelectedParentId(p.parentUserId)}
                                  className={`w-full text-left px-4 py-3 transition-colors ${selected ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
                                >
                                  <p className="text-sm font-medium text-gray-900 truncate">
                                    {p.name}
                                  </p>
                                  {p.email && (
                                    <p className="text-xs text-gray-500 truncate">{p.email}</p>
                                  )}
                                </button>
                              )
                            })
                          )}
                        </div>
                      </div>
                    </>
                  )
                })()}
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowAddParentModal(false)
                      setSelectedParentId('')
                      setParentSearchQuery('')
                    }}
                    className={buttonClass('soft', true)}
                  >
                    {t('cancel')}
                  </button>
                  <button
                    onClick={handleAddParent}
                    disabled={!selectedParentId}
                    className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-primary-600 rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50"
                  >
                    {t('addMember')}
                  </button>
                </div>
              </>
            )}
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
