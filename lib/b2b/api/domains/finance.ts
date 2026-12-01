import type { ApiCoreCtor } from '../core'
import { ApiError, cache } from '../core'
import type {
  AttendanceRecord,
  BillingStatusResponse,
  ChildBillingProfile,
  CreateBillingProfileInput,
  CreateInvoiceInput,
  FeeRecord,
  Invoice,
  InvoiceEvent,
  InvoiceExportParams,
  InvoiceReceipt,
  InvoiceSummary,
  ReconciliationOverview,
  ReconciliationRun,
  RefundMethod,
} from '../types/finance'

export function withFinanceApi<TBase extends ApiCoreCtor>(Base: TBase) {
  return class FinanceApi extends Base {
    async getBillingStatus(orgId: string) {
      return this.request<BillingStatusResponse>(`/orgs/${orgId}/billing/status`)
    }

    async startTrial(
      orgId: string
    ): Promise<{ ok: boolean; trialEndsAt?: string; alreadyTrialing?: boolean }> {
      cache.invalidate()
      return this.request<{ ok: boolean; trialEndsAt?: string; alreadyTrialing?: boolean }>(
        `/orgs/${orgId}/billing/start-trial`,
        { method: 'POST', body: JSON.stringify({}) }
      )
    }

    async createStripeCheckout(
      orgId: string,
      planId: string
    ): Promise<{ ok: boolean; url: string }> {
      cache.invalidate()
      const successUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing?stripe=success`
      const cancelUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing?stripe=cancel`
      return this.request<{ ok: boolean; url: string }>(`/orgs/${orgId}/billing/checkout`, {
        method: 'POST',
        body: JSON.stringify({ planId, successUrl, cancelUrl }),
      })
    }

    async createBillingPortalSession(orgId: string): Promise<{ ok: boolean; url: string }> {
      // returnUrl is required by the backend schema (400 without it) — it was
      // previously sent as an empty body, so this call always failed validation.
      const returnUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/b2b/billing`
      return this.request<{ ok: boolean; url: string }>(`/orgs/${orgId}/billing/portal`, {
        method: 'POST',
        body: JSON.stringify({ returnUrl }),
      })
    }

    async cancelSubscription(orgId: string): Promise<{ ok: boolean }> {
      cache.invalidate()
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/billing/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    async resumeSubscription(orgId: string): Promise<{ ok: boolean }> {
      cache.invalidate()
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/billing/resume`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    async getInvoices(
      orgId: string,
      params?: { parentId?: string; status?: string; branchId?: string }
    ): Promise<{ ok: boolean; invoices: Invoice[] }> {
      const qs = new URLSearchParams()
      if (params?.parentId) qs.set('parentId', params.parentId)
      if (params?.status) qs.set('status', params.status)
      if (params?.branchId) qs.set('branchId', params.branchId)
      const query = qs.toString() ? `?${qs}` : ''
      return this.cachedRequest<{ ok: boolean; invoices: Invoice[] }>(
        `/orgs/${orgId}/invoices${query}`,
        `invoices:${orgId}:${query}`,
        'default'
      )
    }

    async getReconciliation(orgId: string): Promise<ReconciliationOverview> {
      const res = await this.request<{ ok: boolean } & ReconciliationOverview>(
        `/orgs/${orgId}/billing/reconciliation`
      )
      return { lastRun: res.lastRun, incidents: res.incidents }
    }

    async reconcileNow(orgId: string): Promise<ReconciliationRun> {
      const res = await this.request<{ ok: boolean; result: ReconciliationRun }>(
        `/orgs/${orgId}/billing/reconcile`,
        { method: 'POST' }
      )
      return res.result
    }

    async resolvePaymentIncident(orgId: string, incidentId: string): Promise<void> {
      await this.request(`/orgs/${orgId}/billing/incidents/${incidentId}/resolve`, {
        method: 'POST',
      })
    }

    async getBillingReminders(orgId: string): Promise<{ enabled: boolean; schedule: number[] }> {
      const res = await this.request<{ ok: boolean; enabled: boolean; schedule: number[] }>(
        `/orgs/${orgId}/billing/reminders`
      )
      return { enabled: res.enabled, schedule: res.schedule }
    }

    async setBillingReminders(orgId: string, enabled: boolean): Promise<void> {
      await this.request(`/orgs/${orgId}/billing/reminders`, {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      })
    }

    async getInvoiceSummary(
      orgId: string,
      params: { from: string; to: string; branchId?: string }
    ): Promise<{ summary: InvoiceSummary; truncated: boolean }> {
      const qs = new URLSearchParams({ from: params.from, to: params.to })
      if (params.branchId) qs.set('branchId', params.branchId)
      const res = await this.request<{ ok: boolean; summary: InvoiceSummary; truncated: boolean }>(
        `/orgs/${orgId}/invoices/summary?${qs}`
      )
      return { summary: res.summary, truncated: res.truncated }
    }

    /** The invoices of a period as a spreadsheet file, ready to be saved. */
    async downloadInvoicesCsv(
      orgId: string,
      params: InvoiceExportParams,
      retryAuth = true
    ): Promise<{ blob: Blob; filename: string }> {
      if (!this.token) await this.resolveToken(false)
      const qs = new URLSearchParams({ from: params.from, to: params.to })
      if (params.basis) qs.set('basis', params.basis)
      if (params.branchId) qs.set('branchId', params.branchId)
      if (params.lang) qs.set('lang', params.lang)

      const headers = new Headers()
      if (this.token) headers.set('Authorization', `Bearer ${this.token}`)
      const response = await fetch(`${this.baseUrl}/orgs/${orgId}/invoices/export?${qs}`, {
        cache: 'no-store',
        headers,
      })

      if (response.status === 401 && retryAuth && this.tokenProvider) {
        const previous = this.token
        const refreshed = await this.resolveToken(true)
        if (refreshed && refreshed !== previous)
          return this.downloadInvoicesCsv(orgId, params, false)
      }
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: `HTTP ${response.status}` }))
        throw new ApiError(error.error || 'Export failed', response.status, error.code)
      }
      const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')
      return {
        blob: await response.blob(),
        filename: named?.[1] ?? `nuroo-invoices_${params.from}_${params.to}.csv`,
      }
    }

    async getInvoiceEvents(orgId: string, invoiceId: string): Promise<InvoiceEvent[]> {
      const res = await this.request<{ ok: boolean; events: InvoiceEvent[] }>(
        `/orgs/${orgId}/invoices/${invoiceId}/events`
      )
      return res.events
    }

    async createInvoice(
      orgId: string,
      data: CreateInvoiceInput
    ): Promise<{ ok: boolean; invoice: Invoice }> {
      cache.invalidate(`invoices:${orgId}`)
      return this.request<{ ok: boolean; invoice: Invoice }>(`/orgs/${orgId}/invoices`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }

    /**
     * Records a refund that was made outside Nuroo (in Finik's cabinet, in cash, by transfer).
     * `requestId` stays the same for one attempt, so a second click records nothing new.
     */
    async recordRefund(
      orgId: string,
      invoiceId: string,
      data: { requestId: string; amount: number; reason: string; method: RefundMethod }
    ): Promise<{ ok: boolean; invoice: Invoice; duplicate: boolean }> {
      cache.invalidate(`invoices:${orgId}`)
      return this.request<{ ok: boolean; invoice: Invoice; duplicate: boolean }>(
        `/orgs/${orgId}/invoices/${invoiceId}/refunds`,
        { method: 'POST', body: JSON.stringify(data) }
      )
    }

    async getInvoiceReceipt(orgId: string, invoiceId: string): Promise<InvoiceReceipt> {
      const res = await this.request<{ ok: boolean; receipt: InvoiceReceipt }>(
        `/orgs/${orgId}/invoices/${invoiceId}/receipt`
      )
      return res.receipt
    }

    async cancelInvoice(
      orgId: string,
      invoiceId: string
    ): Promise<{ ok: boolean; invoice: Invoice }> {
      cache.invalidate(`invoices:${orgId}`)
      return this.request<{ ok: boolean; invoice: Invoice }>(
        `/orgs/${orgId}/invoices/${invoiceId}/cancel`,
        { method: 'PATCH' }
      )
    }

    async getBillingProfiles(
      orgId: string,
      params?: { childId?: string }
    ): Promise<{ ok: boolean; profiles: ChildBillingProfile[] }> {
      const qs = new URLSearchParams()
      if (params?.childId) qs.set('childId', params.childId)
      const query = qs.toString() ? `?${qs}` : ''
      return this.cachedRequest<{ ok: boolean; profiles: ChildBillingProfile[] }>(
        `/orgs/${orgId}/billing/profiles${query}`,
        `billing:profiles:${orgId}:${query}`,
        'default'
      )
    }

    async createBillingProfile(
      orgId: string,
      data: CreateBillingProfileInput
    ): Promise<{ ok: boolean; profile: ChildBillingProfile }> {
      return this.request<{ ok: boolean; profile: ChildBillingProfile }>(
        `/orgs/${orgId}/billing/profiles`,
        { method: 'POST', body: JSON.stringify(data) }
      )
    }

    async updateBillingProfile(
      orgId: string,
      profileId: string,
      updates: Partial<
        Pick<CreateBillingProfileInput, 'amount' | 'dueDayOfMonth' | 'note'> & {
          status: 'active' | 'paused' | 'canceled'
        }
      >
    ): Promise<{ ok: boolean; profile: ChildBillingProfile }> {
      return this.request<{ ok: boolean; profile: ChildBillingProfile }>(
        `/orgs/${orgId}/billing/profiles/${profileId}`,
        { method: 'PATCH', body: JSON.stringify(updates) }
      )
    }

    async generateMonthlyInvoices(
      orgId: string
    ): Promise<{ ok: boolean; result: { created: number; skipped: number; failed: number } }> {
      return this.request<{
        ok: boolean
        result: { created: number; skipped: number; failed: number }
      }>(`/orgs/${orgId}/billing/generate-monthly-invoices`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
    }

    async markOverdueInvoices(orgId: string): Promise<{ ok: boolean; result: { marked: number } }> {
      return this.request<{ ok: boolean; result: { marked: number } }>(
        `/orgs/${orgId}/billing/mark-overdue`,
        { method: 'POST', body: JSON.stringify({}) }
      )
    }

    async getPaymentProviders(orgId: string): Promise<{
      providers?: {
        finik?: {
          enabled: boolean
          merchantId?: string
          secretKeySet?: boolean
          configuredAt?: string
        }
      }
    }> {
      return this.cachedRequest(
        `/orgs/${orgId}/payment-providers`,
        `payment-providers:${orgId}`,
        'default'
      )
    }

    async configureFinik(orgId: string, data: { merchantId: string }): Promise<{ ok: boolean }> {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/payment-providers/finik`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }

    async verifyPayment(paymentId: string) {
      return this.request<{
        ok: boolean
        payment: { id: string; status: string; planId: string; amount: number; currency: string }
        error?: string
      }>(`/payments/${paymentId}/verify`)
    }

    // Finance — Attendance
    async getAttendance(orgId: string, date: string) {
      return this.request<{ ok: boolean; date: string; records: AttendanceRecord[] }>(
        `/orgs/${orgId}/attendance?date=${date}`
      )
    }

    async saveAttendance(
      orgId: string,
      data: {
        childId: string
        childName: string
        date: string
        status: 'present' | 'absent' | 'late'
        note?: string
      }
    ) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/attendance`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }

    // Finance — Monthly Fees
    async getMonthlyFees(orgId: string, month: string, branchId?: string) {
      const qs = new URLSearchParams({ month })
      if (branchId) qs.set('branchId', branchId)
      return this.request<{ ok: boolean; month: string; records: FeeRecord[] }>(
        `/orgs/${orgId}/finance?${qs}`
      )
    }

    async saveFee(
      orgId: string,
      data: {
        childId: string
        childName: string
        month: string
        amount: number
        status: 'paid' | 'pending' | 'overdue'
        note?: string
      }
    ) {
      return this.request<{ ok: boolean }>(`/orgs/${orgId}/finance`, {
        method: 'POST',
        body: JSON.stringify(data),
      })
    }
  }
}
