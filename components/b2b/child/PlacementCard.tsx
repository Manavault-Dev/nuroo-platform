'use client'

import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CalendarCheck, GraduationCap, Pencil, Plus, UserRound, Users } from 'lucide-react'
import { PageSpinner, Spinner } from '@/components/ui/Spinner'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { buttonClass } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { apiClient, type ChildPlacement } from '@/lib/b2b/api'

interface Props {
  orgId: string
  childId: string
  /** only an administrator changes the admission day and the programme */
  isAdmin: boolean
  /** null while it loads */
  placement: ChildPlacement | null
  failed: boolean
  reload: () => void
}

const HEX = /^#[0-9a-f]{3,8}$/i

/**
 * The top of a child's profile: when they were admitted, which group and teacher they have, and
 * the classes their programme includes.
 */
export function PlacementCard({ orgId, childId, isAdmin, placement, failed, reload }: Props) {
  const t = useTranslations('b2b.pages.childProfile')
  const locale = useLocale()
  const [editing, setEditing] = useState<'admission' | 'program' | null>(null)

  const day = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  if (failed) {
    return (
      <p className="rounded-3xl border border-red-100 bg-red-50 px-5 py-4 text-sm text-red-700">
        {t('failed')}{' '}
        <button type="button" onClick={() => reload()} className="font-semibold underline">
          {t('retry')}
        </button>
      </p>
    )
  }
  if (!placement) return <PageSpinner />

  const group = placement.groups[0]
  const label = 'text-xs font-semibold uppercase tracking-wide text-gray-400'

  return (
    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-bold text-gray-900">{t('placement.title')}</h2>
      <dl className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <div className="flex gap-3">
          <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
          <div className="min-w-0">
            <dt className={label}>{t('placement.admission')}</dt>
            <dd className="mt-1 text-sm font-semibold text-gray-900">
              {placement.enrolledAt ? day(placement.enrolledAt) : t('placement.admissionUnknown')}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setEditing('admission')}
                  className="-my-2 ml-2 inline-flex items-center gap-1 py-2 text-xs font-semibold text-primary-600 hover:underline"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  {placement.enrolledAt ? t('edit') : t('placement.setAdmission')}
                </button>
              )}
            </dd>
            {!placement.enrolledAt && placement.joinedAt && (
              <p className="mt-0.5 text-xs text-gray-400">
                {t('placement.joinedHint', { date: day(placement.joinedAt) })}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <Users className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" aria-hidden="true" />
          <div className="min-w-0">
            <dt className={label}>{t('placement.group')}</dt>
            <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-gray-900">
              {group ? (
                <>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full bg-gray-300"
                    style={
                      group.color && HEX.test(group.color)
                        ? { backgroundColor: group.color }
                        : undefined
                    }
                    aria-hidden="true"
                  />
                  <span className="truncate">{placement.groups.map((g) => g.name).join(', ')}</span>
                </>
              ) : (
                <span className="font-normal text-gray-400">{t('placement.noGroup')}</span>
              )}
            </dd>
          </div>
        </div>

        <div className="flex gap-3">
          <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" aria-hidden="true" />
          <div className="min-w-0">
            <dt className={label}>{t('placement.teacher')}</dt>
            <dd className="mt-1 truncate text-sm font-semibold text-gray-900">
              {placement.teacher?.name ?? (
                <span className="font-normal text-gray-400">{t('placement.noTeacher')}</span>
              )}
            </dd>
          </div>
        </div>
      </dl>

      <div className="mt-5 border-t border-gray-100 pt-4">
        <div className="mb-2 flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <h3 className={label}>{t('placement.program')}</h3>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setEditing('program')}
              className="-my-2 ml-auto inline-flex items-center gap-1 py-2 text-xs font-semibold text-primary-600 hover:underline"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              {t('placement.editProgram')}
            </button>
          )}
        </div>
        {placement.program.length === 0 ? (
          <p className="text-sm text-gray-400">{t('placement.programEmpty')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {placement.program.map((c) => (
              <li
                key={c}
                className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-800"
              >
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing === 'admission' && (
        <AdmissionModal
          orgId={orgId}
          childId={childId}
          current={placement.enrolledAt}
          fallback={placement.joinedAt}
          onClose={() => setEditing(null)}
          onDone={() => reload()}
        />
      )}
      {editing === 'program' && (
        <ProgramModal
          orgId={orgId}
          childId={childId}
          catalog={placement.catalog}
          chosen={placement.program}
          onClose={() => setEditing(null)}
          onDone={() => reload()}
        />
      )}
    </section>
  )
}

function AdmissionModal({
  orgId,
  childId,
  current,
  fallback,
  onClose,
  onDone,
}: {
  orgId: string
  childId: string
  current: string | null
  fallback: string | null
  onClose: () => void
  onDone: () => void
}) {
  const t = useTranslations('b2b.pages.childProfile')
  const uid = useId()
  const [value, setValue] = useState(current ?? fallback ?? '')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(false)

  const save = async (next: string | null) => {
    setSaving(true)
    setFailure(false)
    try {
      await apiClient.setChildEnrollment(orgId, childId, next)
      onDone()
      onClose()
    } catch {
      setFailure(true)
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="sm" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('placement.admissionModal.title')}
        titleId={`${uid}-title`}
        icon={CalendarCheck}
        tone="teal"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <Field label={t('placement.admissionModal.label')} htmlFor={`${uid}-day`}>
          <Input
            id={`${uid}-day`}
            type="date"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        {failure && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {t('placement.admissionModal.failed')}
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        {current && (
          <button
            type="button"
            onClick={() => void save(null)}
            disabled={saving}
            className={buttonClass('secondary', true)}
          >
            {t('placement.admissionModal.clear')}
          </button>
        )}
        <button
          type="button"
          onClick={() => void save(value)}
          disabled={saving || !value}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}

function ProgramModal({
  orgId,
  childId,
  catalog,
  chosen,
  onClose,
  onDone,
}: {
  orgId: string
  childId: string
  catalog: string[]
  chosen: string[]
  onClose: () => void
  onDone: () => void
}) {
  const t = useTranslations('b2b.pages.childProfile')
  const uid = useId()
  const [classes, setClasses] = useState<string[]>(catalog)
  const [picked, setPicked] = useState<Set<string>>(new Set(chosen))
  const [other, setOther] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(false)

  // a class this child already has stays on the list even if the organization dropped it
  const options = [...new Set([...classes, ...chosen])]

  const toggle = (name: string) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  const addOther = () => {
    const name = other.trim()
    if (!name) return
    if (!options.includes(name)) setClasses((c) => [...c, name])
    setPicked((s) => new Set(s).add(name))
    setOther('')
  }

  const save = async () => {
    setSaving(true)
    setFailure(false)
    try {
      await apiClient.setChildProgram(
        orgId,
        childId,
        options.filter((c) => picked.has(c))
      )
      onDone()
      onClose()
    } catch {
      setFailure(true)
      setSaving(false)
    }
  }

  return (
    <Modal onClose={saving ? undefined : onClose} size="md" labelledBy={`${uid}-title`}>
      <ModalHeader
        title={t('placement.programModal.title')}
        titleId={`${uid}-title`}
        icon={GraduationCap}
        tone="amber"
        onClose={onClose}
        closeLabel={t('cancel')}
        disabled={saving}
      />
      <ModalBody>
        <p className="mb-3 text-sm text-gray-500">{t('placement.programModal.hint')}</p>
        <ul className="space-y-1">
          {options.map((name) => (
            <li key={name}>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-2 text-sm text-gray-800 hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={picked.has(name)}
                  onChange={() => toggle(name)}
                  className="h-5 w-5 rounded border-gray-300 text-primary-600"
                />
                {name}
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-end gap-2">
          <div className="flex-1">
            <Field label={t('placement.programModal.addLabel')} htmlFor={`${uid}-other`}>
              <Input
                id={`${uid}-other`}
                value={other}
                maxLength={60}
                onChange={(e) => setOther(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addOther()
                  }
                }}
                placeholder={t('placement.programModal.addPlaceholder')}
              />
            </Field>
          </div>
          <button
            type="button"
            onClick={addOther}
            disabled={!other.trim()}
            className={`${buttonClass('secondary')} mb-px`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('placement.programModal.add')}
          </button>
        </div>
        {failure && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {t('placement.programModal.failed')}
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className={buttonClass('secondary', true)}
        >
          {t('cancel')}
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className={buttonClass('primary', true)}
        >
          {saving && <Spinner size="sm" className="!text-white" />}
          {t('save')}
        </button>
      </ModalFooter>
    </Modal>
  )
}
