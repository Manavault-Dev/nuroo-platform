'use client'

import { PRESET_COLORS } from './utils'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { X, Loader2 } from 'lucide-react'
import { inputClass, labelClass, textareaClass } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import type { GroupsCtx } from './useGroupsPage'

export function GroupFormModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    editingGroup,
    groupColor,
    groupDescription,
    groupName,
    handleSaveGroup,
    resetGroupForm,
    savingGroup,
    setGroupColor,
    setGroupDescription,
    setGroupName,
    setShowGroupModal,
    showGroupModal,
    t,
  } = ctx

  return (
    <>
      {/* ── Create/Edit Group Modal ──────────────────────────────────────── */}
      {showGroupModal && (
        <Modal
          onClose={() => {
            setShowGroupModal(false)
            resetGroupForm()
          }}
        >
          <ModalBody pad="full">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingGroup ? t('editGroup') : t('newGroupTitle')}
                </h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  {editingGroup ? t('editGroupDesc') : t('createGroupDesc')}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowGroupModal(false)
                  resetGroupForm()
                }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveGroup} className="space-y-5">
              <div>
                <label className={labelClass}>
                  {t('nameLabel')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder={t('namePlaceholder')}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>{t('descriptionLabel')}</label>
                <textarea
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  rows={3}
                  placeholder={t('descriptionPlaceholder')}
                  className={textareaClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('colorLabel')}
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setGroupColor(c)}
                      className={`w-8 h-8 rounded-full border-2 transition-all ${groupColor === c ? 'border-gray-900 scale-110' : 'border-transparent hover:scale-105'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={groupColor}
                    onChange={(e) => setGroupColor(e.target.value)}
                    className="w-8 h-8 rounded-full border border-gray-200 cursor-pointer overflow-hidden"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowGroupModal(false)
                    resetGroupForm()
                  }}
                  className={buttonClass('soft', true)}
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingGroup || !groupName.trim()}
                  className={buttonClass('primary', true)}
                >
                  {savingGroup && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingGroup ? t('save') : t('create')}
                </button>
              </div>
            </form>
          </ModalBody>
        </Modal>
      )}
    </>
  )
}
