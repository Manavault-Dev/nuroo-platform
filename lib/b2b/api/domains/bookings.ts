import type { ApiCoreCtor } from '../core'
import type { BookingSetup } from '../../bookingSetup'

export function withBookingsApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class BookingsApi extends Base {
    // ── Bookings ──────────────────────────────────────────────────────────────

    async getOrgBookings(orgId: string, status?: string, specialistId?: string, branchId?: string) {
      const params = new URLSearchParams()
      if (status) params.set('status', status)
      if (specialistId) params.set('specialistId', specialistId)
      if (branchId) params.set('branchId', branchId)
      const q = params.size > 0 ? `?${params}` : ''
      return this.request<{
        ok: boolean
        bookings: {
          id: string
          orgId: string
          specialistId: string
          branchId?: string | null
          parentId: string
          childId: string | null
          serviceId: string | null
          slotId: string
          date: string
          startTime: string
          endTime: string
          status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
          intakeStatus: 'none' | 'pending' | 'submitted' | 'reviewed'
          intakeFormId: string | null
          notes: string | null
          cancelReason: string | null
          meetingUrl?: string | null
          paymentStatus?: 'pending' | 'paid' | 'released' | null
          paymentDueAt?: string | null
          createdAt: string
          updatedAt: string
        }[]
      }>(`/orgs/${orgId}/bookings${q}`)
    }

    async updateBookingStatus(
      orgId: string,
      bookingId: string,
      status: 'confirmed' | 'completed' | 'cancelled',
      cancelReason?: string
    ) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/bookings/${bookingId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, cancelReason }),
      })
    }

    // ── Intake submissions ────────────────────────────────────────────────────

    async getBookingIntake(orgId: string, bookingId: string) {
      return this.request<{
        intake: {
          answers: Record<string, string | boolean>
          submittedAt: string
          templateSnapshot: {
            name: string
            fields: unknown[]
            sections?: unknown[]
          }
        } | null
      }>(`/orgs/${orgId}/bookings/${bookingId}/intake`)
    }

    async markIntakeReviewed(orgId: string, bookingId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/bookings/${bookingId}/intake/reviewed`, {
        method: 'POST',
      })
    }

    /** Why online booking is on or off, and what the centre still has to fill in. */
    async getBookingSetup(orgId: string) {
      return this.request<{ ok: boolean } & BookingSetup>(`/orgs/${orgId}/booking-setup`)
    }

    // ── Services ──────────────────────────────────────────────────────────────

    async getOrgServices(orgId: string) {
      return this.request<{
        services: {
          id: string
          name: string
          description: string | null
          durationMinutes: number
          price: number
          currency: string
          specialistId: string
          intakeFormId: string | null
          isOnline?: boolean
        }[]
      }>(`/orgs/${orgId}/services`)
    }

    async createOrgService(
      orgId: string,
      payload: {
        name: string
        description?: string | null
        durationMinutes: number
        price: number
        currency: string
        specialistId?: string | null
        intakeFormId?: string | null
        isOnline?: boolean
      }
    ) {
      return this.request<{ ok: boolean; service: { id: string } }>(`/orgs/${orgId}/services`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    }

    async updateOrgService(
      orgId: string,
      serviceId: string,
      payload: {
        name?: string
        description?: string | null
        durationMinutes?: number
        price?: number
        currency?: string
        specialistId?: string | null
        intakeFormId?: string | null
        isOnline?: boolean
      }
    ) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/services/${serviceId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
    }

    async deleteOrgService(orgId: string, serviceId: string) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/services/${serviceId}`, {
        method: 'DELETE',
      })
    }

    async ensureDefaultIntakeTemplate(orgId: string) {
      return this.request<{ form: { id: string } }>(`/orgs/${orgId}/default-intake-template`, {
        method: 'POST',
      })
    }

    // ── Specialist availability ────────────────────────────────────────────────

    async getSpecialistAvailability(orgId: string, specialistId: string) {
      return this.request<{
        availability: {
          schedule: Record<string, { start: string; end: string }[]>
          slotDurationMinutes: number
          breakBetweenSlotsMinutes: number
        } | null
      }>(`/orgs/${orgId}/specialists/${specialistId}/availability`)
    }

    async updateSpecialistAvailability(
      orgId: string,
      specialistId: string,
      payload: {
        schedule: Record<string, { start: string; end: string }[]>
        slotDurationMinutes: number
        breakBetweenSlotsMinutes: number
      }
    ) {
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/specialists/${specialistId}/availability`,
        { method: 'PUT', body: JSON.stringify(payload) }
      )
    }

    // ── Schedule blocking ──────────────────────────────────────────────────────

    async getSpecialistBlocking(orgId: string, specialistId: string) {
      return this.request<{
        blocks: Array<{
          id: string
          startDate: string
          endDate: string
          startTime: string | null
          endTime: string | null
          reason: string | null
          createdAt: string
        }>
      }>(`/orgs/${orgId}/specialists/${specialistId}/blocking`)
    }

    async createSpecialistBlock(
      orgId: string,
      specialistId: string,
      payload: {
        startDate: string
        endDate: string
        startTime?: string | null
        endTime?: string | null
        reason?: string | null
      }
    ) {
      return this.request<{ ok: boolean; block: { id: string } }>(
        `/orgs/${orgId}/specialists/${specialistId}/blocking`,
        { method: 'POST', body: JSON.stringify(payload) }
      )
    }

    async deleteSpecialistBlock(orgId: string, specialistId: string, blockId: string) {
      return this.request<{ ok: boolean }>(
        `/orgs/${orgId}/specialists/${specialistId}/blocking/${blockId}`,
        { method: 'DELETE' }
      )
    }

    // ── Google Calendar integration ──────────────────────────────────────────

    async getCalendarConnectUrl() {
      return this.request<{ ok: boolean; url: string }>('/calendar/connect')
    }

    async getCalendarStatus() {
      return this.request<{
        ok: boolean
        connected: boolean
        googleEmail?: string
        connectedAt?: string
      }>('/calendar/status')
    }

    async disconnectCalendar() {
      return this.request<{ ok: boolean }>('/calendar/disconnect', { method: 'DELETE' })
    }
  }
}
