'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertCircle, Archive, ArchiveRestore, Plus, Tags, Trash2 } from 'lucide-react'
import { useAlert } from '@/components/ui/AlertDialog'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Input, NativeSelect } from '@/components/ui/Field'
import {
  ApiError,
  apiClient,
  type ExpenseCategory,
  type ExpenseCategoryInput,
  type ExpenseCategoryKind,
} from '@/lib/b2b/api'

/** A set to choose from, not a free colour picker: a picker would save on every movement. */
export const CATEGORY_COLORS = [
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#DB2777',
  '#DC2626',
  '#F97316',
  '#F59E0B',
  '#CA8A04',
  '#16A34A',
  '#14B8A6',
  '#0891B2',
  '#64748B',
] as const

const KINDS: ExpenseCategoryKind[] = ['operating', 'capital']

interface Props {
  orgId: string
  categories: ExpenseCategory[]
  onClose: () => void
  /** Categories changed: the list behind this window should be loaded again. */
  onChanged: () => void
}

function Swatches({
  value,
  onPick,
  label,
}: {
  value: string
  onPick: (color: string) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {CATEGORY_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value.toLowerCase() === color.toLowerCase()}
          aria-label={color}
          onClick={() => onPick(color)}
          style={{ backgroundColor: color }}
          className={`h-6 w-6 rounded-full transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
            value.toLowerCase() === color.toLowerCase() ? 'ring-2 ring-gray-900 ring-offset-2' : ''
          }`}
        />
      ))}
    </div>
  )
}

export function CategoriesModal({ orgId, categories, onClose, onChanged }: Props) {
  const t = useTranslations('b2b.pages.finance.expenses.categoriesModal')
  const { confirm } = useAlert()
  const uid = useId()
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0])
  const [kind, setKind] = useState<ExpenseCategoryKind>('operating')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const active = categories.filter((c) => !c.archived)
  const archived = categories.filter((c) => c.archived)

  /** Run one change, tell the person in their words if it fails, and refresh the list. */
  const run = async (action: () => Promise<unknown>, inUseMessage = t('hint')) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      onChanged()
      return true
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined
      setError(
        code === 'DUPLICATE_NAME'
          ? t('duplicate')
          : code === 'CATEGORY_IN_USE'
            ? inUseMessage
            : t('failed')
      )
      return false
    } finally {
      setBusy(false)
    }
  }

  const add = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const ok = await run(() =>
      apiClient.createExpenseCategory(orgId, { name: trimmed, color, kind })
    )
    if (ok) setName('')
  }

  const patch = (category: ExpenseCategory, change: ExpenseCategoryInput) =>
    run(() => apiClient.updateExpenseCategory(orgId, category.id, change), t('kindLocked'))

  const remove = async (category: ExpenseCategory) => {
    const sure = await confirm(t('deleteConfirm', { name: category.name }), {
      title: t('delete'),
      confirmLabel: t('delete'),
      cancelLabel: t('close'),
    })
    if (sure) await run(() => apiClient.deleteExpenseCategory(orgId, category.id))
  }

  return (
    <Modal onClose={onClose} size="xl" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('title')}
        titleId={`${uid}-title`}
        subtitle={t('hint')}
        icon={Tags}
        tone="violet"
        onClose={onClose}
        closeLabel={t('close')}
      />
      <ModalBody>
        <div className="space-y-5">
          {/* a new category */}
          <div className="space-y-3 rounded-2xl border border-gray-100 bg-gray-50 p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void add()}
                placeholder={t('namePlaceholder')}
                aria-label={t('namePlaceholder')}
                className="min-w-0 flex-1"
              />
              <NativeSelect
                value={kind}
                onChange={(e) => setKind(e.target.value as ExpenseCategoryKind)}
                aria-label={t('kind.operating')}
                className="sm:w-48"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`kind.${k}`)}
                  </option>
                ))}
              </NativeSelect>
              <button
                type="button"
                onClick={() => void add()}
                disabled={busy || !name.trim()}
                className={`${buttonClass('primary')} shrink-0 whitespace-nowrap`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('add')}
              </button>
            </div>
            <Swatches value={color} onPick={setColor} label={t('color')} />
            {kind === 'capital' && <p className="text-xs text-gray-500">{t('kindHint')}</p>}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <ul className="space-y-2">
            {active.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                busy={busy}
                colorLabel={t('color')}
                onChange={(change) => patch(category, change)}
                onRemove={() => remove(category)}
              />
            ))}
          </ul>

          {archived.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                {t('archived')}
              </h3>
              <ul className="space-y-2">
                {archived.map((category) => (
                  <li
                    key={category.id}
                    className="flex items-center gap-3 rounded-2xl border border-gray-100 px-4 py-2.5 text-gray-500"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full opacity-50"
                      style={{ backgroundColor: category.color }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{category.name}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void patch(category, { archived: false })}
                      className={buttonClass('soft')}
                    >
                      <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                      {t('restore')}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <button type="button" onClick={onClose} className={buttonClass('primary', true)}>
          {t('close')}
        </button>
      </ModalFooter>
    </Modal>
  )
}

function CategoryRow({
  category,
  busy,
  colorLabel,
  onChange,
  onRemove,
}: {
  category: ExpenseCategory
  busy: boolean
  colorLabel: string
  onChange: (change: ExpenseCategoryInput) => Promise<boolean>
  onRemove: () => void
}) {
  const t = useTranslations('b2b.pages.finance.expenses.categoriesModal')
  const [name, setName] = useState(category.name)
  const [picking, setPicking] = useState(false)

  const saveName = async () => {
    const trimmed = name.trim()
    if (!trimmed) return setName(category.name)
    if (trimmed === category.name) return
    if (!(await onChange({ name: trimmed }))) setName(category.name)
  }

  return (
    <li className="rounded-2xl border border-gray-100 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setPicking((p) => !p)}
          aria-label={colorLabel}
          aria-expanded={picking}
          className="h-6 w-6 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
          style={{ backgroundColor: category.color }}
        />
        <Input
          value={name}
          maxLength={60}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void saveName()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          aria-label={category.name}
          className="min-w-0 flex-1 !py-2"
        />
        <NativeSelect
          value={category.kind}
          disabled={busy}
          onChange={(e) => void onChange({ kind: e.target.value as ExpenseCategoryKind })}
          aria-label={t('kind.operating')}
          className="!w-40 !py-2"
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`kind.${k}`)}
            </option>
          ))}
        </NativeSelect>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onChange({ archived: true })}
          aria-label={t('archive')}
          title={t('archive')}
          className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
        >
          <Archive className="h-5 w-5" aria-hidden="true" />
        </button>
        {!category.system && (
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            aria-label={t('delete')}
            title={t('delete')}
            className="rounded-xl p-2 text-gray-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <Trash2 className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
      {picking && (
        <div className="mt-3">
          <Swatches
            value={category.color}
            label={colorLabel}
            onPick={(color) => {
              setPicking(false)
              void onChange({ color })
            }}
          />
        </div>
      )}
    </li>
  )
}
