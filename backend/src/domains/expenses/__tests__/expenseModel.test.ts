import { describe, it, expect } from 'vitest'
import {
  createCategorySchema,
  createExpenseSchema,
  docToExpense,
  hasAtMostTwoDecimals,
  latestExpenseDay,
  PRESET_CATEGORIES,
  sameCategoryName,
  updateCategorySchema,
  updateExpenseSchema,
} from '../expenseModel.js'

const valid = {
  amount: 12500,
  date: '2026-11-10',
  categoryId: 'rent',
  paymentMethod: 'bank_transfer' as const,
}

describe('starting categories', () => {
  it('are the eighteen the organization asked for, each with a unique key', () => {
    expect(PRESET_CATEGORIES).toHaveLength(18)
    expect(new Set(PRESET_CATEGORIES.map((c) => c.key)).size).toBe(18)
    expect(new Set(PRESET_CATEGORIES.map((c) => c.name)).size).toBe(18)
  })

  it('include waste removal, added in version 2 so older organizations are topped up', () => {
    expect(PRESET_CATEGORIES.find((c) => c.key === 'waste')).toMatchObject({
      name: 'Вывоз мусора',
      kind: 'operating',
      since: 2,
    })
  })

  it('count only capital investments as capital spending', () => {
    const capital = PRESET_CATEGORIES.filter((c) => c.kind === 'capital').map((c) => c.key)
    expect(capital).toEqual(['capex'])
  })

  it('all carry a valid colour', () => {
    for (const c of PRESET_CATEGORIES) expect(c.color).toMatch(/^#[0-9A-F]{6}$/i)
  })
})

describe('an expense', () => {
  it('accepts the usual fields', () => {
    expect(createExpenseSchema.safeParse(valid).success).toBe(true)
    expect(
      createExpenseSchema.safeParse({
        ...valid,
        branchId: 'b1',
        counterparty: 'ОсОО Свет',
        comment: 'Ноябрь',
      }).success
    ).toBe(true)
  })

  it.each([0, -5, 10_000_000_000, Number.NaN, 12.345])('rejects the amount %s', (amount) => {
    expect(createExpenseSchema.safeParse({ ...valid, amount }).success).toBe(false)
  })

  it('takes two decimals but not three', () => {
    expect(hasAtMostTwoDecimals(10.25)).toBe(true)
    expect(hasAtMostTwoDecimals(0.1 + 0.2)).toBe(true)
    expect(hasAtMostTwoDecimals(10.255)).toBe(false)
  })

  it('rejects an amount written as text', () => {
    expect(createExpenseSchema.safeParse({ ...valid, amount: '100' }).success).toBe(false)
  })

  it.each(['2026-13-01', '2026-02-30', '10.11.2026', '', '1999-12-31'])(
    'rejects the date %s',
    (date) => {
      expect(createExpenseSchema.safeParse({ ...valid, date }).success).toBe(false)
    }
  )

  it('lets a payment be written down a few months ahead, not years', () => {
    const limit = latestExpenseDay()
    expect(createExpenseSchema.safeParse({ ...valid, date: limit }).success).toBe(true)
    expect(createExpenseSchema.safeParse({ ...valid, date: '2099-01-01' }).success).toBe(false)
  })

  it('rejects an unknown payment method and unknown fields', () => {
    expect(createExpenseSchema.safeParse({ ...valid, paymentMethod: 'barter' }).success).toBe(false)
    expect(createExpenseSchema.safeParse({ ...valid, createdBy: 'someone' }).success).toBe(false)
  })

  it('cannot be changed to nothing', () => {
    expect(updateExpenseSchema.safeParse({}).success).toBe(false)
    expect(updateExpenseSchema.safeParse({ comment: 'fixed' }).success).toBe(true)
  })

  it('reads a stored document into the shape the API returns', () => {
    const expense = docToExpense('e1', {
      amount: 100,
      date: '2026-11-10',
      categoryId: 'rent',
      createdAt: new Date('2026-11-10T06:00:00Z'),
      receipt: { name: 'check.pdf', contentType: 'application/pdf', bytes: 2048 },
    })
    expect(expense).toMatchObject({
      id: 'e1',
      currency: 'KGS',
      branchId: null,
      counterparty: null,
      createdAt: '2026-11-10T06:00:00.000Z',
      receipt: { name: 'check.pdf', contentType: 'application/pdf', bytes: 2048 },
    })
    expect(docToExpense('e2', {}).receipt).toBeNull()
  })
})

describe('a category', () => {
  it('needs a name and a colour that looks like one', () => {
    expect(createCategorySchema.safeParse({ name: 'Ремонт' }).success).toBe(true)
    expect(createCategorySchema.safeParse({ name: '  ' }).success).toBe(false)
    expect(createCategorySchema.safeParse({ name: 'Ремонт', color: 'red' }).success).toBe(false)
    expect(createCategorySchema.safeParse({ name: 'Ремонт', kind: 'capital' }).success).toBe(true)
    expect(createCategorySchema.safeParse({ name: 'Ремонт', kind: 'weird' }).success).toBe(false)
  })

  it('can be archived but not changed to nothing', () => {
    expect(updateCategorySchema.safeParse({ archived: true }).success).toBe(true)
    expect(updateCategorySchema.safeParse({}).success).toBe(false)
  })

  it('is the same as another with the same name, whatever the case or spaces', () => {
    expect(sameCategoryName(' Аренда ', 'аренда')).toBe(true)
    expect(sameCategoryName('Аренда', 'Вода')).toBe(false)
  })
})
