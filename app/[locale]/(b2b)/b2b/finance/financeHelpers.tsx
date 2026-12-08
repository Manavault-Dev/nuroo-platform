'use client'

export type Tab = 'invoices' | 'expenses' | 'summary'

export const resolveActiveTab = (tab: string | null): Tab => {
  if (tab === 'expenses') return 'expenses'
  if (tab === 'summary') return 'summary'
  return 'invoices'
}
