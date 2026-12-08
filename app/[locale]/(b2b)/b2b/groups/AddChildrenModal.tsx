'use client'

import { Check, Loader2, Search, X } from 'lucide-react'
import { Modal, ModalBody } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import type { GroupsCtx } from './useGroupsPage'

/**
 * Children of the centre to put in the open group: any child on the roster (in the person's
 * branch), whether or not a parent has connected. Several at once.
 */
export function AddChildrenModal({ ctx }: { ctx: GroupsCtx }) {
  const {
    addPicked,
    addingChildren,
    candidates,
    childSearch,
    closeAddChildren,
    loadingCandidates,
    picked,
    selectedGroup,
    setChildSearch,
    showAddChildren,
    t,
    togglePicked,
  } = ctx

  if (!showAddChildren || !selectedGroup) return null

  const q = childSearch.trim().toLowerCase()
  const shown = q
    ? candidates.filter(
        (c) => c.name.toLowerCase().includes(q) || (c.parentName ?? '').toLowerCase().includes(q)
      )
    : candidates
  const free = shown.filter((c) => !c.inGroup)
  const allPicked = free.length > 0 && free.every((c) => picked.has(c.childId))
  const pickAll = () => {
    for (const c of free) {
      if (allPicked ? picked.has(c.childId) : !picked.has(c.childId)) togglePicked(c.childId)
    }
  }

  return (
    <Modal onClose={closeAddChildren} layer="z-[70]">
      <ModalBody pad="full">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-gray-900">{t('addChildrenTitle')}</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              {t('addChildrenHint', { group: selectedGroup.name })}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAddChildren}
            aria-label={t('cancel')}
            className="rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {loadingCandidates ? (
          <div className="flex justify-center py-10" aria-busy="true">
            <Loader2 className="h-6 w-6 animate-spin text-primary-500" aria-hidden="true" />
          </div>
        ) : candidates.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
            {t('noChildrenAtCentre')}
          </p>
        ) : (
          <>
            <label className="relative mb-3 block">
              <span className="sr-only">{t('childSearchPlaceholder')}</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                aria-hidden="true"
              />
              <input
                id="group-child-search"
                type="search"
                value={childSearch}
                onChange={(e) => setChildSearch(e.target.value)}
                placeholder={t('childSearchPlaceholder')}
                className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-primary-400 focus:ring-2 focus:ring-primary-100"
              />
            </label>

            {free.length > 1 && (
              <button
                type="button"
                onClick={pickAll}
                className="mb-2 text-xs font-semibold text-primary-700 hover:underline"
              >
                {allPicked ? t('unpickAll') : t('pickAll', { count: free.length })}
              </button>
            )}

            <ul
              className="max-h-72 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200 bg-white"
              aria-label={t('addChildrenTitle')}
            >
              {shown.length === 0 && (
                <li className="px-4 py-6 text-center text-sm text-gray-400">
                  {t('noChildrenFound')}
                </li>
              )}
              {shown.map((c) => {
                const on = picked.has(c.childId)
                return (
                  <li key={c.childId}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={c.inGroup || on}
                      disabled={c.inGroup}
                      onClick={() => togglePicked(c.childId)}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors disabled:cursor-default ${on ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${c.inGroup ? 'border-gray-200 bg-gray-100 text-gray-400' : on ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white'}`}
                        aria-hidden="true"
                      >
                        {(on || c.inGroup) && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm font-medium ${c.inGroup ? 'text-gray-400' : 'text-gray-900'}`}
                        >
                          {c.name || t('unnamed')}
                          {c.age !== null && (
                            <span className="font-normal text-gray-400">
                              {' · '}
                              {t('childAge', { count: c.age })}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {c.inGroup
                            ? t('alreadyInGroup')
                            : c.parentName
                              ? t('parentLine', { name: c.parentName })
                              : t('parentNotConnected')}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={closeAddChildren} className={buttonClass('soft', true)}>
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => void addPicked()}
            disabled={picked.size === 0 || addingChildren}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
          >
            {addingChildren && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {picked.size > 0 ? t('addPicked', { count: picked.size }) : t('addMember')}
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}
