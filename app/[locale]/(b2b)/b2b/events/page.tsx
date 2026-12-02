'use client'

import { useEffect, useState } from 'react'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { useOpenFromQuery } from '@/lib/b2b/useOpenFromQuery'
import { getIdToken } from '@/lib/b2b/authClient'
import { isoToLocalInput } from '@/lib/b2b/dateInput'
import { EmptyState, primaryButtonClass } from '@/components/ui/soft'
import { Plus, Calendar, Loader2 } from 'lucide-react'
import { API, EMPTY_FORM, OrgEvent, Registration } from '@/components/b2b/events/eventsModel'
import { EventCard } from '@/components/b2b/events/EventCard'
import { RegistrationsPanel } from '@/components/b2b/events/RegistrationsPanel'
import { EventModal } from '@/components/b2b/events/EventModal'
import { useAlert } from '@/components/ui/AlertDialog'

export default function EventsPage() {
  const { orgId, isAdmin, isLoading } = usePageAuth()
  const { confirm } = useAlert()
  const [events, setEvents] = useState<OrgEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  // The dashboard's "Create event" lands here with the form already open.
  useOpenFromQuery('new', () => openCreate())
  const [editing, setEditing] = useState<OrgEvent | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [regsEvent, setRegsEvent] = useState<OrgEvent | null>(null)
  const [regs, setRegs] = useState<Registration[]>([])
  const [regsLoading, setRegsLoading] = useState(false)

  const fetchEvents = async () => {
    if (!orgId) return
    setLoading(true)
    try {
      const token = await getIdToken()
      const res = await fetch(`${API}/orgs/${orgId}/events`, {
        // Per-user data: never answer from the browser's URL-keyed HTTP cache.
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        const data = await res.json()
        setEvents(data.events ?? [])
        setError('')
      } else {
        setError('Не удалось загрузить мероприятия')
      }
    } catch {
      setError('Не удалось загрузить мероприятия')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isLoading && orgId) fetchEvents()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, orgId])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (ev: OrgEvent) => {
    setEditing(ev)
    setForm({
      title: ev.title,
      description: ev.description,
      date: isoToLocalInput(ev.date),
      endDate: isoToLocalInput(ev.endDate),
      location: ev.location,
      city: ev.city ?? '',
      format: ev.format,
      price: ev.price,
      currency: ev.currency,
      spotsTotal: ev.spotsTotal,
      status: ev.status,
      coverUrl: ev.coverUrl ?? '',
    })
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!orgId || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const token = await getIdToken()
      const body = {
        ...form,
        date: form.date ? new Date(form.date).toISOString() : undefined,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
        coverUrl: form.coverUrl || null,
        city: form.city || null,
      }
      const url = editing
        ? `${API}/orgs/${orgId}/events/${editing.id}`
        : `${API}/orgs/${orgId}/events`
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        setModalOpen(false)
        await fetchEvents()
      } else {
        setSaveError('Не удалось сохранить мероприятие')
      }
    } catch {
      setSaveError('Не удалось сохранить мероприятие')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!orgId) return
    const title = events.find((e) => e.id === id)?.title
    const ok = await confirm(
      title
        ? `Удалить мероприятие «${title}»? Это действие необратимо.`
        : 'Удалить мероприятие? Это действие необратимо.',
      { title: 'Удалить мероприятие', confirmLabel: 'Удалить', cancelLabel: 'Отмена' }
    )
    if (!ok) return
    setDeleting(id)
    try {
      const token = await getIdToken()
      const res = await fetch(`${API}/orgs/${orgId}/events/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        setEvents((prev) => prev.filter((e) => e.id !== id))
      } else {
        setError('Не удалось удалить мероприятие')
      }
    } catch {
      setError('Не удалось удалить мероприятие')
    } finally {
      setDeleting(null)
    }
  }

  const openRegistrations = async (ev: OrgEvent) => {
    setRegsEvent(ev)
    setRegs([])
    setRegsLoading(true)
    try {
      const token = await getIdToken()
      const res = await fetch(`${API}/orgs/${orgId}/events/${ev.id}/registrations`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        const data = await res.json()
        setRegs(data.registrations ?? [])
      }
    } catch {
      setRegs([])
    } finally {
      setRegsLoading(false)
    }
  }

  const exportCsv = () => {
    if (!regsEvent || regs.length === 0) return
    const header = 'Имя,Email,Телефон,Дата регистрации'
    const rows = regs.map((r) =>
      [
        r.displayName ?? '—',
        r.email ?? '—',
        r.phone ?? '—',
        new Date(r.registeredAt).toLocaleString('ru-RU'),
      ]
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(',')
    )
    const csv = [header, ...rows].join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `registrations-${regsEvent.id}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleTogglePublish = async (ev: OrgEvent) => {
    if (!orgId) return
    const next = ev.status === 'published' ? 'draft' : 'published'
    try {
      const token = await getIdToken()
      const res = await fetch(`${API}/orgs/${orgId}/events/${ev.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      })
      if (res.ok) {
        await fetchEvents()
      } else {
        setError('Не удалось изменить статус мероприятия')
      }
    } catch {
      setError('Не удалось изменить статус мероприятия')
    }
  }

  if (isLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {isAdmin && (
        <div className="flex justify-end mb-8">
          <button onClick={openCreate} className={primaryButtonClass}>
            <Plus className="w-4 h-4" />
            Создать
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          tone="violet"
          title="Мероприятий пока нет"
          hint="Создайте первое мероприятие: мастер-класс, вебинар или встречу для родителей."
          action={
            isAdmin ? (
              <button onClick={openCreate} className={primaryButtonClass}>
                <Plus className="w-4 h-4" />
                Создать мероприятие
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {events.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              isAdmin={isAdmin}
              deleting={deleting === ev.id}
              onEdit={() => openEdit(ev)}
              onDelete={() => handleDelete(ev.id)}
              onTogglePublish={() => handleTogglePublish(ev)}
              onViewRegistrations={() => openRegistrations(ev)}
            />
          ))}
        </div>
      )}

      {regsEvent && (
        <RegistrationsPanel
          event={regsEvent}
          regs={regs}
          loading={regsLoading}
          onClose={() => setRegsEvent(null)}
          onExport={exportCsv}
        />
      )}

      {modalOpen && (
        <EventModal
          form={form}
          editing={editing}
          saving={saving}
          error={saveError}
          onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  )
}
