/**
 * What a child's profile keeps besides the basics: the day they were admitted, the classes of
 * their programme, specialists' diagnostics, and a journal of successes and events. Pure (no
 * database): the shapes, the checks, and how a stored document is read back.
 */
import { z } from 'zod'
import { isDay } from '../payments/invoiceReport.js'

/** The classes an organization starts with; an administrator can add their own. */
export const DEFAULT_PROGRAM_CLASSES = [
  'Логопед',
  'Дефектолог',
  'Музыкальный руководитель',
  'Английский',
  'Кыргызский',
  'Общая физическая подготовка',
] as const

/** The areas a diagnostic scores, each from 1 (needs a lot of help) to 5 (age norm or above). */
export const DIAGNOSTIC_DOMAINS = [
  'speech',
  'understanding',
  'fineMotor',
  'grossMotor',
  'attention',
  'memory',
  'social',
  'selfCare',
] as const
export type DiagnosticDomain = (typeof DIAGNOSTIC_DOMAINS)[number]

export const JOURNAL_TYPES = ['achievement', 'event'] as const
export type JournalType = (typeof JOURNAL_TYPES)[number]

export const EVENT_KINDS = [
  'illness',
  'injury',
  'groupChange',
  'holiday',
  'parentTalk',
  'other',
] as const
export type EventKind = (typeof EVENT_KINDS)[number]

const day = z
  .string()
  .refine(isDay, { message: 'dates must be written as YYYY-MM-DD' })
  .refine((d) => d >= '2000-01-01', { message: 'date is too far in the past' })

const className = z.string().trim().min(1).max(60)

export const enrollmentSchema = z.object({ enrolledAt: day.nullable() }).strict()

export const programSchema = z
  .object({ classes: z.array(className).max(40) })
  .strict()
  .transform((v) => ({ classes: [...new Set(v.classes)] }))

export const catalogSchema = z
  .object({ classes: z.array(className).max(60) })
  .strict()
  .transform((v) => ({ classes: [...new Set(v.classes)] }))

const scoresSchema = z
  .object(
    Object.fromEntries(
      DIAGNOSTIC_DOMAINS.map((d) => [d, z.number().int().min(1).max(5).optional()])
    ) as Record<DiagnosticDomain, z.ZodOptional<z.ZodNumber>>
  )
  .strict()

export const diagnosticSchema = z
  .object({
    date: day,
    /** the specialist's field: "Логопед", "Дефектолог" … */
    area: z.string().trim().min(1, { message: 'say whose diagnostic it is' }).max(60),
    scores: scoresSchema.default({}),
    conclusion: z.string().trim().max(4000).nullish(),
    recommendations: z.string().trim().max(4000).nullish(),
    visibleToParent: z.boolean().default(false),
  })
  .strict()
  .refine((v) => Object.keys(v.scores).length > 0 || !!v.conclusion, {
    message: 'give at least one score or a conclusion',
    path: ['scores'],
  })

export const journalSchema = z
  .object({
    type: z.enum(JOURNAL_TYPES),
    date: day,
    title: z.string().trim().min(1, { message: 'give it a title' }).max(120),
    text: z.string().trim().max(2000).nullish(),
    /** only for an event */
    kind: z.enum(EVENT_KINDS).nullish(),
    visibleToParent: z.boolean().default(false),
  })
  .strict()

export interface Diagnostic {
  id: string
  date: string
  area: string
  scores: Partial<Record<DiagnosticDomain, number>>
  conclusion: string | null
  recommendations: string | null
  visibleToParent: boolean
  authorId: string
  authorName: string
  createdAt: string | null
}

export interface JournalEntry {
  id: string
  type: JournalType
  date: string
  title: string
  text: string | null
  kind: EventKind | null
  visibleToParent: boolean
  authorId: string
  authorName: string
  createdAt: string | null
}

const iso = (v: unknown): string | null =>
  typeof (v as { toDate?: () => Date })?.toDate === 'function'
    ? (v as { toDate: () => Date }).toDate().toISOString()
    : null

export function docToDiagnostic(id: string, d: Record<string, unknown>): Diagnostic {
  const raw = (d.scores ?? {}) as Record<string, unknown>
  const scores: Diagnostic['scores'] = {}
  for (const key of DIAGNOSTIC_DOMAINS) {
    const n = raw[key]
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5) scores[key] = n
  }
  return {
    id,
    date: String(d.date ?? ''),
    area: String(d.area ?? ''),
    scores,
    conclusion: typeof d.conclusion === 'string' && d.conclusion ? d.conclusion : null,
    recommendations:
      typeof d.recommendations === 'string' && d.recommendations ? d.recommendations : null,
    visibleToParent: d.visibleToParent === true,
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? ''),
    createdAt: iso(d.createdAt),
  }
}

export function docToJournal(id: string, d: Record<string, unknown>): JournalEntry {
  return {
    id,
    type: (JOURNAL_TYPES as readonly unknown[]).includes(d.type)
      ? (d.type as JournalType)
      : 'event',
    date: String(d.date ?? ''),
    title: String(d.title ?? ''),
    text: typeof d.text === 'string' && d.text ? d.text : null,
    kind: (EVENT_KINDS as readonly unknown[]).includes(d.kind) ? (d.kind as EventKind) : null,
    visibleToParent: d.visibleToParent === true,
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? ''),
    createdAt: iso(d.createdAt),
  }
}

/** Newest day first; the same day, the one written last first. */
export function newestFirst<T extends { date: string; createdAt: string | null }>(a: T, b: T) {
  return b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
}
