/**
 * Parses a pasted table (Excel / Google Sheets copy = tab separated) or a CSV
 * file into marketplace listing rows for POST /admin/orgs/import/bulk.
 * Headers may be Russian or English; unknown columns are ignored.
 */

export interface CatalogRow {
  name: string
  city?: string
  address?: string
  contactPhone?: string
  whatsappNumber?: string
  websiteUrl?: string
  categories?: string[]
  description?: string
  logoUrl?: string
  sourceUrl?: string
}

export interface ParsedCatalog {
  rows: CatalogRow[]
  /** Human-readable problems, one per skipped row or unusable table. */
  errors: string[]
}

type Field = keyof CatalogRow

const HEADER_ALIASES: Record<Field, string[]> = {
  name: ['name', 'название', 'организация', 'наименование'],
  city: ['city', 'город'],
  address: ['address', 'адрес'],
  contactPhone: ['phone', 'телефон', 'тел', 'contactphone'],
  whatsappNumber: ['whatsapp', 'ватсап', 'вотсап', 'whatsappnumber'],
  websiteUrl: ['website', 'site', 'сайт', 'websiteurl'],
  categories: ['categories', 'category', 'категории', 'категория'],
  description: ['description', 'описание'],
  logoUrl: ['logo', 'logourl', 'логотип', 'лого'],
  sourceUrl: ['source', 'sourceurl', 'источник'],
}

const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Splits delimited text into rows, honouring "quoted, fields" and "" escapes. */
export function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  row.push(cell)
  rows.push(row)
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

function detectDelimiter(firstLine: string): string {
  const counts: Array<[string, number]> = ['\t', ';', ','].map((d) => [
    d,
    firstLine.split(d).length - 1,
  ])
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 0 ? counts[0][0] : ','
}

export function parseCatalogRows(text: string): ParsedCatalog {
  const clean = text.replace(/^﻿/, '')
  if (!clean.trim()) return { rows: [], errors: ['Таблица пустая'] }

  const table = splitDelimited(clean, detectDelimiter(clean.split(/\r?\n/, 1)[0]))
  const [header, ...body] = table

  const columnOf = new Map<Field, number>()
  header.forEach((cell, index) => {
    const key = normalizeHeader(cell)
    for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<[Field, string[]]>) {
      if (!columnOf.has(field) && aliases.includes(key)) columnOf.set(field, index)
    }
  })

  if (!columnOf.has('name')) {
    return {
      rows: [],
      errors: ['Не найдена колонка «Название» (name). Первая строка должна быть заголовком.'],
    }
  }

  const rows: CatalogRow[] = []
  const errors: string[] = []

  body.forEach((cells, i) => {
    const get = (field: Field) => (cells[columnOf.get(field) ?? -1] ?? '').trim()
    const name = get('name')
    if (!name) {
      errors.push(`Строка ${i + 2}: нет названия — пропущена`)
      return
    }
    const row: CatalogRow = { name }
    for (const field of [
      'city',
      'address',
      'contactPhone',
      'whatsappNumber',
      'websiteUrl',
      'description',
      'logoUrl',
      'sourceUrl',
    ] as const) {
      const value = get(field)
      if (value) row[field] = value
    }
    const categories = get('categories')
      .split(/[,;]/)
      .map((c) => c.trim())
      .filter(Boolean)
    if (categories.length > 0) row.categories = categories.slice(0, 20)
    rows.push(row)
  })

  return { rows, errors }
}
