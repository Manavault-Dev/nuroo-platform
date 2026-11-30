/**
 * What an invoice is for. One payment flow serves every product, so each invoice says
 * where it came from instead of every product inventing its own money logic.
 */
export const INVOICE_SOURCE_TYPES = [
  'monthly_tuition',
  'booking',
  'course',
  'event_ticket',
  'manual',
] as const

export type InvoiceSourceType = (typeof INVOICE_SOURCE_TYPES)[number]

/** What a person may choose when creating an invoice by hand: monthly ones are made by the system. */
export const MANUAL_SOURCE_TYPES: readonly InvoiceSourceType[] = [
  'manual',
  'booking',
  'course',
  'event_ticket',
]

export const isInvoiceSourceType = (value: unknown): value is InvoiceSourceType =>
  typeof value === 'string' && (INVOICE_SOURCE_TYPES as readonly string[]).includes(value)

/**
 * The source of a stored invoice. Invoices made before this field existed are told apart
 * by what they carry: those generated from a billing profile are monthly tuition,
 * the rest were typed in by a person.
 */
export function resolveSourceType(stored: {
  sourceType?: unknown
  billingProfileId?: unknown
}): InvoiceSourceType {
  if (isInvoiceSourceType(stored.sourceType)) return stored.sourceType
  return stored.billingProfileId ? 'monthly_tuition' : 'manual'
}
