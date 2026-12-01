'use client'

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import {
  apiClient,
  type AttendanceRecord,
  type Invoice,
  type CreateInvoiceInput,
  type ChildSummary,
  type ChildBillingProfile,
  type Branch,
} from '@/lib/b2b/api'
import { Tab, AttendanceStatus, todayDate, tomorrowDate, resolveActiveTab } from './financeHelpers'

export function useFinancePage() {
  const t = useTranslations('b2b.pages.finance')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { orgId, isAdmin, isLoading } = usePageAuth()
  const activeTab = resolveActiveTab(searchParams.get('tab'), isAdmin)
  const visibleTabs = (isAdmin ? ['attendance', 'invoices'] : ['attendance']) as Tab[]

  const [attendanceDate, setAttendanceDate] = useState(todayDate)
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [loadingAttendance, setLoadingAttendance] = useState(false)
  const [savingAttendance, setSavingAttendance] = useState<string | null>(null)
  const [pendingAttendance, setPendingAttendance] = useState<
    Map<string, { status: AttendanceStatus; note: string }>
  >(new Map())
  const [saveError, setSaveError] = useState<string | null>(null)

  // Invoices state
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [finikConfigured, setFinikConfigured] = useState<boolean | null>(null)
  const [finikInfo, setFinikInfo] = useState<{
    merchantId?: string
    configuredAt?: string
  } | null>(null)
  const [showFinikModal, setShowFinikModal] = useState(false)
  const [finikForm, setFinikForm] = useState({ merchantId: '' })
  const [showMerchantId, setShowMerchantId] = useState(false)
  const [savingFinik, setSavingFinik] = useState(false)
  const [showCreateInvoice, setShowCreateInvoice] = useState(false)
  const [children, setChildren] = useState<ChildSummary[]>([])
  const [invoiceForm, setInvoiceForm] = useState<{
    childId: string
    amount: string
    description: string
    dueDate: string
  }>({ childId: '', amount: '', description: '', dueDate: '' })
  const [creatingInvoice, setCreatingInvoice] = useState(false)
  const [createInvoiceError, setCreateInvoiceError] = useState<string | null>(null)
  const [cancellingInvoice, setCancellingInvoice] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [historyFor, setHistoryFor] = useState<string | null>(null)
  const [receiptFor, setReceiptFor] = useState<string | null>(null)
  const [refundFor, setRefundFor] = useState<Invoice | null>(null)

  // Billing profiles state
  const [billingProfiles, setBillingProfiles] = useState<ChildBillingProfile[]>([])
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  const [showSetupBillingModal, setShowSetupBillingModal] = useState(false)
  const [billingProfileForm, setBillingProfileForm] = useState<{
    childId: string
    amount: string
    dueDayOfMonth: string
    note: string
  }>({ childId: '', amount: '', dueDayOfMonth: '5', note: '' })
  const [creatingProfile, setCreatingProfile] = useState(false)
  const [updatingProfile, setUpdatingProfile] = useState<{
    id: string
    action: 'pause' | 'resume' | 'cancel'
  } | null>(null)
  const [generatingInvoices, setGeneratingInvoices] = useState(false)
  const [generateInvoicesMessage, setGenerateInvoicesMessage] = useState<{
    type: 'success' | 'info' | 'error'
    text: string
  } | null>(null)
  const [expandedChild, setExpandedChild] = useState<string | null>(null)
  const financeLoadSeq = useRef(0)

  // Branch filter (enterprise multi-branch orgs)
  const [branches, setBranches] = useState<Branch[]>([])
  const [branchFilter, setBranchFilter] = useState('')

  const loadAttendance = useCallback(async (oid: string, date: string) => {
    setLoadingAttendance(true)
    try {
      const res = await apiClient.getAttendance(oid, date)
      setAttendanceRecords(res.records ?? [])
      const next = new Map<string, { status: AttendanceStatus; note: string }>()
      for (const r of res.records ?? []) {
        next.set(r.childId, { status: r.status, note: r.note ?? '' })
      }
      setPendingAttendance(next)
    } catch {
      setAttendanceRecords([])
    } finally {
      setLoadingAttendance(false)
    }
  }, [])

  const loadInvoices = useCallback(async (oid: string, branchId?: string) => {
    setLoadingInvoices(true)
    try {
      const res = await apiClient.getInvoices(oid, branchId ? { branchId } : undefined)
      setInvoices(res.invoices ?? [])
    } catch {
      setInvoices([])
    } finally {
      setLoadingInvoices(false)
    }
  }, [])

  const loadPaymentProviders = useCallback(async (oid: string) => {
    try {
      const res = await apiClient.getPaymentProviders(oid)
      const finik = res.providers?.finik
      const enabled = finik?.enabled === true
      setFinikConfigured(enabled)
      setFinikInfo(
        enabled
          ? { merchantId: finik?.merchantId, configuredAt: finik?.configuredAt ?? undefined }
          : null
      )
    } catch {
      setFinikConfigured(false)
      setFinikInfo(null)
    }
  }, [])

  const [loadingChildren, setLoadingChildren] = useState(false)

  const loadBillingProfiles = useCallback(async (oid: string) => {
    setLoadingProfiles(true)
    try {
      const res = await apiClient.getBillingProfiles(oid)
      setBillingProfiles(res.profiles ?? [])
    } catch {
      setBillingProfiles([])
    } finally {
      setLoadingProfiles(false)
    }
  }, [])

  const loadFinanceData = useCallback(async (oid: string, branchId?: string) => {
    const seq = ++financeLoadSeq.current
    setLoadingInvoices(true)
    setLoadingChildren(true)
    setLoadingProfiles(true)
    setFinikConfigured(null)

    const [invoicesResult, providersResult, childrenResult, profilesResult] =
      await Promise.allSettled([
        apiClient.getInvoices(oid, branchId ? { branchId } : undefined),
        apiClient.getPaymentProviders(oid),
        apiClient.getChildren(oid),
        apiClient.getBillingProfiles(oid),
      ])

    if (seq !== financeLoadSeq.current) return

    if (invoicesResult.status === 'fulfilled') {
      setInvoices(invoicesResult.value.invoices ?? [])
    } else {
      setInvoices([])
    }

    if (providersResult.status === 'fulfilled') {
      const finik = providersResult.value.providers?.finik
      const enabled = finik?.enabled === true
      setFinikConfigured(enabled)
      setFinikInfo(
        enabled
          ? { merchantId: finik?.merchantId, configuredAt: finik?.configuredAt ?? undefined }
          : null
      )
    } else {
      setFinikConfigured(false)
      setFinikInfo(null)
    }

    if (childrenResult.status === 'fulfilled') {
      setChildren(Array.isArray(childrenResult.value) ? childrenResult.value : [])
    } else {
      setChildren([])
    }

    if (profilesResult.status === 'fulfilled') {
      setBillingProfiles(profilesResult.value.profiles ?? [])
    } else {
      setBillingProfiles([])
    }

    setLoadingInvoices(false)
    setLoadingChildren(false)
    setLoadingProfiles(false)
  }, [])

  useEffect(() => {
    if (orgId && activeTab === 'attendance') loadAttendance(orgId, attendanceDate)
  }, [orgId, activeTab, attendanceDate, loadAttendance])

  useEffect(() => {
    if (orgId && activeTab === 'invoices') {
      loadFinanceData(orgId, branchFilter || undefined)
    }
  }, [orgId, activeTab, branchFilter, loadFinanceData])

  useEffect(() => {
    if (!orgId || !isAdmin) return
    apiClient
      .getBranches(orgId)
      .then((res) => setBranches(res.branches ?? []))
      .catch(() => setBranches([]))
  }, [orgId, isAdmin])

  useEffect(() => {
    if (isLoading || !isAdmin || searchParams.get('tab')) return
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set('tab', 'invoices')
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false })
  }, [isLoading, isAdmin, pathname, router, searchParams])

  const saveAttendance = async (record: AttendanceRecord) => {
    if (!orgId) return
    const pending = pendingAttendance.get(record.childId)
    if (!pending?.status) return
    setSavingAttendance(record.childId)
    setSaveError(null)
    try {
      await apiClient.saveAttendance(orgId, {
        childId: record.childId,
        childName: record.childName,
        date: attendanceDate,
        status: pending.status,
        note: pending.note || undefined,
      })
      await loadAttendance(orgId, attendanceDate)
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Failed to save attendance'
      setSaveError(msg)
    } finally {
      setSavingAttendance(null)
    }
  }

  const setAttendancePending = (childId: string, field: 'status' | 'note', value: string) => {
    setPendingAttendance((prev) => {
      const next = new Map(prev)
      const cur = next.get(childId) ?? { status: null, note: '' }
      next.set(childId, {
        ...cur,
        [field]: field === 'status' && value === '' ? null : value,
      })
      return next
    })
  }

  const handleSaveFinik = async () => {
    if (!orgId || !finikForm.merchantId.trim()) return
    setSavingFinik(true)
    try {
      await apiClient.configureFinik(orgId, { merchantId: finikForm.merchantId.trim() })
      // Reload to get confirmed state from server
      await loadPaymentProviders(orgId)
      setShowFinikModal(false)
      setFinikForm({ merchantId: '' })
      setShowMerchantId(false)
    } catch {
      // keep modal open
    } finally {
      setSavingFinik(false)
    }
  }

  const handleOpenFinikModal = () => {
    // Pre-fill with masked hint so user knows value exists; don't pre-fill actual secret
    setFinikForm({ merchantId: '' })
    setShowMerchantId(false)
    setShowFinikModal(true)
  }

  const handleOpenCreateInvoice = () => {
    setCreateInvoiceError(null)
    setInvoiceForm((form) => ({ ...form, dueDate: form.dueDate || tomorrowDate() }))
    setShowCreateInvoice(true)
  }

  const handleCloseCreateInvoice = () => {
    setShowCreateInvoice(false)
    setCreateInvoiceError(null)
  }

  const handleCreateInvoice = async () => {
    if (!orgId) return
    setCreateInvoiceError(null)

    const child = children.find((c) => c.id === invoiceForm.childId)
    if (!child?.parentId) {
      setCreateInvoiceError(t('invoiceChildRequired'))
      return
    }

    const amount = Number(invoiceForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setCreateInvoiceError(t('invoiceAmountInvalid'))
      return
    }

    const dueDate = new Date(`${invoiceForm.dueDate}T00:00:00`)
    const today = new Date(`${todayDate()}T00:00:00`)
    if (!invoiceForm.dueDate || Number.isNaN(dueDate.getTime()) || dueDate <= today) {
      setCreateInvoiceError(t('invoiceDueDateInvalid'))
      return
    }

    setCreatingInvoice(true)
    try {
      const data: CreateInvoiceInput = {
        parentId: child.parentId,
        childId: invoiceForm.childId,
        amount,
        currency: 'KGS',
        description: invoiceForm.description || child.name || '',
        dueDate: invoiceForm.dueDate,
      }
      await apiClient.createInvoice(orgId, data)
      setShowCreateInvoice(false)
      setInvoiceForm({ childId: '', amount: '', description: '', dueDate: '' })
      setCreateInvoiceError(null)
      await loadInvoices(orgId, branchFilter || undefined)
    } catch (err: unknown) {
      setCreateInvoiceError(err instanceof Error ? err.message : t('invoiceCreateFailed'))
    } finally {
      setCreatingInvoice(false)
    }
  }

  const handleCreateBillingProfile = async () => {
    if (
      !orgId ||
      !billingProfileForm.childId ||
      !billingProfileForm.amount ||
      !billingProfileForm.dueDayOfMonth
    )
      return
    const child = children.find((c) => c.id === billingProfileForm.childId)
    if (!child?.parentId) return
    setCreatingProfile(true)
    try {
      await apiClient.createBillingProfile(orgId, {
        childId: billingProfileForm.childId,
        parentId: child.parentId,
        amount: Number(billingProfileForm.amount),
        currency: 'KGS',
        billingCycle: 'monthly',
        dueDayOfMonth: Number(billingProfileForm.dueDayOfMonth),
        note: billingProfileForm.note || undefined,
      })
      setShowSetupBillingModal(false)
      setBillingProfileForm({ childId: '', amount: '', dueDayOfMonth: '5', note: '' })
      await Promise.all([
        loadBillingProfiles(orgId),
        loadInvoices(orgId, branchFilter || undefined),
      ])
    } catch {
      // keep modal open
    } finally {
      setCreatingProfile(false)
    }
  }

  const handleUpdateBillingProfile = async (
    profileId: string,
    updates: { status: 'active' | 'paused' | 'canceled' }
  ) => {
    if (!orgId) return
    const action =
      updates.status === 'active' ? 'resume' : updates.status === 'paused' ? 'pause' : 'cancel'
    setUpdatingProfile({ id: profileId, action })
    try {
      await apiClient.updateBillingProfile(orgId, profileId, updates)
      await loadBillingProfiles(orgId)
    } catch {
      // ignore
    } finally {
      setUpdatingProfile(null)
    }
  }

  const handleGenerateInvoices = async () => {
    if (!orgId) return
    setGeneratingInvoices(true)
    setGenerateInvoicesMessage(null)
    try {
      const res = await apiClient.generateMonthlyInvoices(orgId)
      await loadInvoices(orgId, branchFilter || undefined)
      const { created, skipped, failed } = res.result
      setGenerateInvoicesMessage({
        type: created > 0 ? 'success' : 'info',
        text:
          created > 0
            ? t('generateInvoicesResult', { created, skipped, failed })
            : t('generateInvoicesNoDue', { skipped }),
      })
    } catch (err: unknown) {
      setGenerateInvoicesMessage({
        type: 'error',
        text: err instanceof Error ? err.message : t('generateInvoicesFailed'),
      })
    } finally {
      setGeneratingInvoices(false)
    }
  }

  const handleCancelInvoice = async (invoiceId: string) => {
    if (!orgId) return
    setCancellingInvoice(invoiceId)
    try {
      await apiClient.cancelInvoice(orgId, invoiceId)
      await loadInvoices(orgId, branchFilter || undefined)
    } catch {
      // ignore
    } finally {
      setCancellingInvoice(null)
    }
  }

  const handleCopyLink = async (invoiceId: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(invoiceId)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      // ignore
    }
  }

  // Unified per-child payment groups (billing profile + invoices merged)
  const childPaymentGroups = useMemo(() => {
    const childIds = new Set([
      ...billingProfiles.map((p) => p.childId),
      ...invoices.map((i) => i.childId),
    ])
    return Array.from(childIds).map((cid) => {
      // Fallback for orphan invoices where the child was removed from the org
      const child: ChildSummary = children.find((c) => c.id === cid) ?? {
        id: cid,
        // a child the organization does not list (a booking from the marketplace), or none at all
        name: invoices.find((i) => i.childId === cid && i.childName)?.childName ?? (cid ? cid : ''),
        parentId: undefined,
        completedTasksCount: 0,
      }
      return {
        child,
        profile: billingProfiles.find((p) => p.childId === cid),
        childInvoices: invoices
          .filter((i) => i.childId === cid)
          .sort(
            (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
          ),
      }
    }) as Array<{
      child: ChildSummary
      profile: ChildBillingProfile | undefined
      childInvoices: Invoice[]
    }>
  }, [billingProfiles, invoices, children])

  const invoiceActivePlans = billingProfiles.filter((p) => p.status === 'active').length

  // Compute client-side effective statuses (past-due upcoming → pending, past-due pending → overdue)
  const todayISO = new Date().toISOString().split('T')[0]
  const getEffectiveStatus = (inv: { status: string; dueDate: string }) => {
    if (inv.status === 'upcoming' && inv.dueDate && inv.dueDate <= todayISO) return 'pending'
    if (inv.status === 'pending' && inv.dueDate && inv.dueDate < todayISO) return 'overdue'
    return inv.status
  }
  const invoicePendingCount = invoices.filter((i) => getEffectiveStatus(i) === 'pending').length
  const invoiceOverdueCount = invoices.filter((i) => getEffectiveStatus(i) === 'overdue').length
  const invoiceOutstanding = invoices
    .filter((i) => ['pending', 'overdue'].includes(getEffectiveStatus(i)))
    .reduce((s, i) => s + i.amount, 0)

  const handleTabChange = (tab: Tab) => {
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set('tab', tab)
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false })
  }

  return {
    t,
    router,
    pathname,
    searchParams,
    orgId,
    isAdmin,
    isLoading,
    activeTab,
    visibleTabs,
    attendanceDate,
    setAttendanceDate,
    attendanceRecords,
    setAttendanceRecords,
    loadingAttendance,
    setLoadingAttendance,
    savingAttendance,
    setSavingAttendance,
    pendingAttendance,
    setPendingAttendance,
    saveError,
    setSaveError,
    invoices,
    setInvoices,
    loadingInvoices,
    setLoadingInvoices,
    finikConfigured,
    setFinikConfigured,
    finikInfo,
    setFinikInfo,
    showFinikModal,
    setShowFinikModal,
    finikForm,
    setFinikForm,
    showMerchantId,
    setShowMerchantId,
    savingFinik,
    setSavingFinik,
    showCreateInvoice,
    setShowCreateInvoice,
    children,
    setChildren,
    invoiceForm,
    setInvoiceForm,
    creatingInvoice,
    setCreatingInvoice,
    createInvoiceError,
    setCreateInvoiceError,
    cancellingInvoice,
    setCancellingInvoice,
    copiedId,
    setCopiedId,
    historyFor,
    setHistoryFor,
    receiptFor,
    setReceiptFor,
    refundFor,
    setRefundFor,
    billingProfiles,
    setBillingProfiles,
    loadingProfiles,
    setLoadingProfiles,
    showSetupBillingModal,
    setShowSetupBillingModal,
    billingProfileForm,
    setBillingProfileForm,
    creatingProfile,
    setCreatingProfile,
    updatingProfile,
    setUpdatingProfile,
    generatingInvoices,
    setGeneratingInvoices,
    generateInvoicesMessage,
    setGenerateInvoicesMessage,
    expandedChild,
    setExpandedChild,
    financeLoadSeq,
    branches,
    setBranches,
    branchFilter,
    setBranchFilter,
    loadAttendance,
    loadInvoices,
    loadPaymentProviders,
    loadingChildren,
    setLoadingChildren,
    loadBillingProfiles,
    loadFinanceData,
    saveAttendance,
    setAttendancePending,
    handleSaveFinik,
    handleOpenFinikModal,
    handleOpenCreateInvoice,
    handleCloseCreateInvoice,
    handleCreateInvoice,
    handleCreateBillingProfile,
    handleUpdateBillingProfile,
    handleGenerateInvoices,
    handleCancelInvoice,
    handleCopyLink,
    childPaymentGroups,
    invoiceActivePlans,
    todayISO,
    getEffectiveStatus,
    invoicePendingCount,
    invoiceOverdueCount,
    invoiceOutstanding,
    handleTabChange,
  }
}

export type FinanceCtx = ReturnType<typeof useFinancePage>
