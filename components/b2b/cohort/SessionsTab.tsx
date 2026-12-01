'use client'

import { useEffect, useState } from 'react'
import { apiClient } from '@/lib/b2b/api'
import {
  Loader2,
  Calendar,
  Plus,
  Check,
  Save,
  ExternalLink,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronUp,
  Trash2,
} from 'lucide-react'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { EmptyState, IconBadge, primaryButtonClass } from '@/components/ui/soft'
import { buttonClass } from '@/components/ui/Button'
import { inputClass } from '@/components/ui/Field'
import { Modal, ModalBody } from '@/components/ui/Modal'
import {
  AttendanceRecord,
  CourseDetailT,
  Participant,
  SESSION_STATUS,
  Session,
} from '@/components/b2b/cohort/cohortModel'

// ─── Attendance Modal ─────────────────────────────────────────────────────────

export function AttendanceModal({
  session,
  participants,
  orgId,
  cohortId,
  onClose,
  onSaved,
  t,
}: {
  session: Session
  participants: Participant[]
  orgId: string
  cohortId: string
  onClose: () => void
  onSaved: (sessionId: string) => void
  t: CourseDetailT
}) {
  const activeParticipants = participants.filter((p) => p.status === 'active')
  const [records, setRecords] = useState<AttendanceRecord>(() =>
    Object.fromEntries(activeParticipants.map((p) => [p.childId, 'present' as const]))
  )
  const [saving, setSaving] = useState(false)
  const [loadingExisting, setLoadingExisting] = useState(true)

  useEffect(() => {
    apiClient
      .getCohortAttendance(orgId, cohortId, session.id)
      .then((res) => {
        if (res.attendance.length > 0) {
          const loaded: AttendanceRecord = {}
          for (const r of res.attendance) loaded[r.childId] = r.status
          setRecords((prev) => ({ ...prev, ...loaded }))
        }
      })
      .catch(() => {})
      .finally(() => setLoadingExisting(false))
  }, [orgId, cohortId, session.id])

  const toggle = (childId: string) => {
    setRecords((prev) => {
      const cur = prev[childId]
      return {
        ...prev,
        [childId]: cur === 'present' ? 'absent' : cur === 'absent' ? 'late' : 'present',
      }
    })
  }

  const save = async () => {
    setSaving(true)
    try {
      await apiClient.saveCohortAttendance(
        orgId,
        cohortId,
        session.id,
        Object.entries(records).map(([childId, status]) => ({ childId, status }))
      )
      onSaved(session.id)
      onClose()
    } catch {
      alert(t('errors.saveAttendance'))
    } finally {
      setSaving(false)
    }
  }

  const AttendanceIcon = ({ status }: { status: 'present' | 'absent' | 'late' }) => {
    if (status === 'present') return <CheckCircle2 className="w-5 h-5 text-emerald-500" />
    if (status === 'absent') return <XCircle className="w-5 h-5 text-red-400" />
    return <MinusCircle className="w-5 h-5 text-amber-400" />
  }

  const statusLabel = {
    present: t('attendance.present'),
    absent: t('attendance.absent'),
    late: t('attendance.late'),
  }

  return (
    <Modal>
      <div className="p-5 sm:p-6 border-b border-gray-100 flex items-center gap-3">
        <IconBadge icon={CheckCircle2} tone="emerald" />
        <div className="min-w-0">
          <h3 className="font-bold text-gray-900">{t('attendance.title')}</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            {session.date} · {session.startTime}–{session.endTime}
          </p>
        </div>
      </div>
      {loadingExisting ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
        </div>
      ) : activeParticipants.length === 0 ? (
        <div className="p-6 text-center text-sm text-gray-400">
          {t('attendance.noActiveParticipants')}
        </div>
      ) : (
        <div className="overflow-y-auto flex-1 p-4 space-y-2">
          {activeParticipants.map((p) => {
            const st = records[p.childId] ?? 'present'
            return (
              <button
                key={p.childId}
                onClick={() => toggle(p.childId)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-gray-200 hover:border-primary-300 hover:bg-primary-50 transition-colors text-left"
              >
                <AttendanceIcon status={st} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{p.childName}</p>
                  {p.parentName && <p className="text-xs text-gray-400 truncate">{p.parentName}</p>}
                </div>
                <span className="text-xs text-gray-400 shrink-0">{statusLabel[st]}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="p-4 sm:p-5 border-t border-gray-100 flex gap-3">
        <button onClick={onClose} className={buttonClass('secondary', true)}>
          {t('actions.cancel')}
        </button>
        <button
          onClick={save}
          disabled={saving || activeParticipants.length === 0}
          className={buttonClass('primary', true)}
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {t('actions.save')}
        </button>
      </div>
    </Modal>
  )
}

// ─── Add Session Modal ────────────────────────────────────────────────────────

export function AddSessionModal({
  orgId,
  cohortId,
  defaultFormat,
  onClose,
  onAdded,
  t,
}: {
  orgId: string
  cohortId: string
  defaultFormat: 'online' | 'offline'
  onClose: () => void
  onAdded: (session: Session) => void
  t: CourseDetailT
}) {
  const [form, setForm] = useState({
    date: '',
    startTime: '09:00',
    endTime: '10:00',
    topic: '',
    meetingUrl: '',
    format: defaultFormat,
  })
  const [saving, setSaving] = useState(false)

  const f = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const save = async () => {
    if (!form.date) return
    setSaving(true)
    try {
      const res = await apiClient.createCohortSession(orgId, cohortId, {
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        topic: form.topic || null,
        meetingUrl: form.meetingUrl || null,
        format: form.format,
      })
      onAdded(res.session)
      onClose()
    } catch {
      alert(t('errors.addSession'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal>
      <ModalBody pad="full">
        <div className="flex items-center gap-3 mb-5">
          <IconBadge icon={Calendar} tone="sky" />
          <h3 className="font-bold text-gray-900">{t('sessions.addSession')}</h3>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              {t('sessions.dateRequired')}
            </label>
            <input type="date" value={form.date} onChange={f('date')} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
                {t('sessions.start')}
              </label>
              <input
                type="time"
                value={form.startTime}
                onChange={f('startTime')}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
                {t('sessions.end')}
              </label>
              <input
                type="time"
                value={form.endTime}
                onChange={f('endTime')}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              {t('sessions.topicOptional')}
            </label>
            <input
              type="text"
              value={form.topic}
              onChange={f('topic')}
              placeholder={t('sessions.topicPlaceholder')}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              {t('sessions.meetingUrlLabel')}
            </label>
            <input
              type="url"
              value={form.meetingUrl}
              onChange={f('meetingUrl')}
              placeholder="https://meet.google.com/..."
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className={buttonClass('secondary', true)}>
            {t('actions.cancel')}
          </button>
          <button
            onClick={save}
            disabled={!form.date || saving}
            className={buttonClass('primary', true)}
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('actions.add')}
          </button>
        </div>
      </ModalBody>
    </Modal>
  )
}

// ─── Sessions Tab ─────────────────────────────────────────────────────────────

export function SessionsTab({
  sessions,
  participants,
  orgId,
  cohortId,
  isAdmin,
  cohortFormat,
  onSessionsChange,
  t,
}: {
  sessions: Session[]
  participants: Participant[]
  orgId: string
  cohortId: string
  isAdmin: boolean
  cohortFormat: 'online' | 'offline'
  onSessionsChange: (s: Session[]) => void
  t: CourseDetailT
}) {
  const [attendanceModal, setAttendanceModal] = useState<Session | null>(null)
  const [addModal, setAddModal] = useState(false)
  const [cancelModal, setCancelModal] = useState<Session | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const handleCancelSession = async () => {
    if (!cancelModal) return
    setCancelling(true)
    try {
      await apiClient.deleteCohortSession(orgId, cohortId, cancelModal.id)
      onSessionsChange(
        sessions.map((s) => (s.id === cancelModal.id ? { ...s, status: 'cancelled' as const } : s))
      )
      setCancelModal(null)
    } catch {
      alert(t('errors.cancelSession'))
    } finally {
      setCancelling(false)
    }
  }

  const sorted = [...sessions].sort((a, b) => {
    const d = a.date.localeCompare(b.date)
    return d !== 0 ? d : a.startTime.localeCompare(b.startTime)
  })

  return (
    <div className="space-y-3">
      {isAdmin && (
        <button onClick={() => setAddModal(true)} className={primaryButtonClass}>
          <Plus className="w-4 h-4" />
          {t('sessions.addSession')}
        </button>
      )}

      {sorted.length === 0 ? (
        <EmptyState
          icon={Calendar}
          tone="sky"
          title={t('sessions.emptyTitle')}
          hint={isAdmin ? t('sessions.emptyHint') : undefined}
        />
      ) : (
        sorted.map((s) => {
          const st = SESSION_STATUS[s.status]
          const isExpanded = expanded === s.id
          return (
            <div
              key={s.id}
              className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden"
            >
              <button
                onClick={() => setExpanded(isExpanded ? null : s.id)}
                className="w-full flex items-start gap-3 p-4 sm:p-5 text-left hover:bg-gray-50 transition-colors"
              >
                <div className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${st.dot}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-gray-900">{s.date}</span>
                    <span className="text-sm text-gray-500">
                      {s.startTime}–{s.endTime}
                    </span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.badge}`}>
                      {t(st.labelKey)}
                    </span>
                  </div>
                  {s.topic && <p className="text-sm text-gray-600 mt-0.5 truncate">{s.topic}</p>}
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                )}
              </button>

              {isExpanded && (
                <div className="border-t border-gray-100 px-4 sm:px-5 pb-4 pt-3 space-y-2">
                  {s.meetingUrl && (
                    <a
                      href={s.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-primary-600 hover:text-primary-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t('sessions.meetingLink')}
                    </a>
                  )}
                  {s.notes && <p className="text-sm text-gray-600">{s.notes}</p>}
                  {isAdmin && s.status !== 'cancelled' && (
                    <div className="flex gap-2 flex-wrap pt-1">
                      {participants.filter((p) => p.status === 'active').length > 0 && (
                        <button
                          onClick={() => setAttendanceModal(s)}
                          className="flex items-center gap-1.5 text-xs font-semibold text-primary-600 border border-primary-200 rounded-xl px-3.5 py-2 hover:bg-primary-50 transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {t('attendance.mark')}
                        </button>
                      )}
                      <button
                        onClick={() => setCancelModal(s)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-red-500 border border-red-200 rounded-xl px-3.5 py-2 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t('actions.cancel')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })
      )}

      {addModal && (
        <AddSessionModal
          orgId={orgId}
          cohortId={cohortId}
          defaultFormat={cohortFormat}
          onClose={() => setAddModal(false)}
          onAdded={(s) => {
            onSessionsChange([...sessions, s])
            setAddModal(false)
          }}
          t={t}
        />
      )}

      {attendanceModal && (
        <AttendanceModal
          session={attendanceModal}
          participants={participants}
          orgId={orgId}
          cohortId={cohortId}
          onClose={() => setAttendanceModal(null)}
          onSaved={(sessionId) => {
            onSessionsChange(
              sessions.map((s) => (s.id === sessionId ? { ...s, status: 'completed' as const } : s))
            )
            setAttendanceModal(null)
          }}
          t={t}
        />
      )}

      {cancelModal && (
        <ConfirmModal
          title={t('sessions.cancelTitle')}
          subtitle={`${cancelModal.date} · ${cancelModal.startTime}–${cancelModal.endTime}`}
          description={t('sessions.cancelDescription')}
          confirmLabel={t('sessions.cancelConfirm')}
          cancelLabel={t('actions.back')}
          loading={cancelling}
          onConfirm={handleCancelSession}
          onCancel={() => setCancelModal(null)}
        />
      )}
    </div>
  )
}
