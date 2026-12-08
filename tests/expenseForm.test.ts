import { describe, it, expect } from 'vitest'
import {
  MAX_RECEIPT_BYTES,
  amountToInput,
  formatDay,
  formatMoney,
  parseAmountInput,
  receiptProblem,
  todayDay,
} from '@/lib/b2b/expenseForm'

describe('reading an amount as people type it', () => {
  it.each([
    ['12500', 12500],
    ['12 500', 12500],
    ['12 500,50', 12500.5],
    ['0,99', 0.99],
    ['100.25', 100.25],
    [' 7 ', 7],
  ])('reads %j as %d', (raw, value) => {
    expect(parseAmountInput(raw)).toBe(value)
  })

  it.each(['', '0', '0,00', '-5', 'abc', '10,555', '1,2,3', '12 сом', '1e5', '10000000000'])(
    'rejects %j',
    (raw) => {
      expect(parseAmountInput(raw)).toBeNull()
    }
  )
})

describe('which files can be a receipt', () => {
  it('takes photos and PDFs', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(receiptProblem({ type, size: 1000 })).toBeNull()
    }
  })

  it('refuses other kinds, whatever their size', () => {
    expect(receiptProblem({ type: 'application/zip', size: 10 })).toBe('wrong_type')
    expect(receiptProblem({ type: '', size: 10 })).toBe('wrong_type')
    expect(receiptProblem({ type: 'text/html', size: 10 })).toBe('wrong_type')
  })

  it('refuses a file above ten megabytes, and takes one of exactly ten', () => {
    expect(receiptProblem({ type: 'image/png', size: MAX_RECEIPT_BYTES })).toBeNull()
    expect(receiptProblem({ type: 'image/png', size: MAX_RECEIPT_BYTES + 1 })).toBe('too_large')
  })
})

describe('showing money and dates', () => {
  it('writes an amount with its currency', () => {
    expect(formatMoney(1500, 'en')).toBe('1,500 KGS')
    expect(formatMoney(0.5, 'en')).toBe('0.50 KGS')
    expect(formatMoney(12500.5, 'en')).toBe('12,500.50 KGS')
    expect(formatMoney(12500.55, 'en')).toBe('12,500.55 KGS')
    expect(formatMoney(-0, 'en')).toBe('0 KGS')
    expect(formatMoney(-3000, 'en')).toBe('-3,000 KGS')
  })

  it('puts a stored amount back without a trailing zero', () => {
    expect(amountToInput(12500)).toBe('12500')
    expect(amountToInput(12.5)).toBe('12.5')
  })

  it('names today on the wall calendar', () => {
    expect(todayDay(new Date(2026, 10, 5))).toBe('2026-11-05')
    expect(todayDay(new Date(2026, 0, 31))).toBe('2026-01-31')
  })
})

describe('showing a day', () => {
  const now = new Date(2026, 11, 2)

  it('leaves the year out for the current one and adds it for another', () => {
    expect(formatDay('2026-12-05', 'en', now)).toBe('Dec 5')
    expect(formatDay('2027-01-10', 'en', now)).toBe('Jan 10, 2027')
  })

  it('gives back text it cannot read as it was', () => {
    expect(formatDay('soon', 'en', now)).toBe('soon')
  })
})
