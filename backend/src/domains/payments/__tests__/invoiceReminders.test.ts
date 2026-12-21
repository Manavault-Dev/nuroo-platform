import { describe, it, expect } from 'vitest'
import {
  CATCH_UP_DAYS,
  REMINDER_STAGES,
  nextReminder,
  reminderMessage,
  stageIndex,
} from '../invoiceReminders.js'

const invoice = (over: Record<string, unknown> = {}) => ({
  status: 'pending' as const,
  dueDate: '2026-12-10',
  paymentUrl: 'https://pay/1',
  lastReminderStage: null as string | null,
  ...over,
})
const stageOn = (today: string, over: Record<string, unknown> = {}) =>
  nextReminder(invoice(over) as Parameters<typeof nextReminder>[0], today)?.id ?? null

describe('the reminder schedule', () => {
  it('is in time order: three before, the day itself, four after', () => {
    expect(REMINDER_STAGES.map((s) => [s.id, s.offset])).toEqual([
      ['before_3', -3],
      ['before_1', -1],
      ['due_today', 0],
      ['overdue_1', 1],
      ['overdue_3', 3],
      ['overdue_7', 7],
      ['overdue_14', 14],
    ])
  })

  it('says nothing earlier than three days before', () => {
    expect(stageOn('2026-12-01')).toBeNull()
    expect(stageOn('2026-12-06')).toBeNull() // four days before
  })

  it('sends each stage on its own day', () => {
    expect(stageOn('2026-12-07')).toBe('before_3')
    expect(stageOn('2026-12-09')).toBe('before_1')
    expect(stageOn('2026-12-10')).toBe('due_today')
    expect(stageOn('2026-12-11')).toBe('overdue_1')
    expect(stageOn('2026-12-13')).toBe('overdue_3')
    expect(stageOn('2026-12-17')).toBe('overdue_7')
    expect(stageOn('2026-12-24')).toBe('overdue_14')
  })

  it('on a day between stages there is nothing new to say', () => {
    expect(stageOn('2026-12-08', { lastReminderStage: 'before_3' })).toBeNull()
    expect(stageOn('2026-12-12', { lastReminderStage: 'overdue_1' })).toBeNull()
    expect(stageOn('2026-12-20', { lastReminderStage: 'overdue_7' })).toBeNull()
  })

  it('never sends the same stage twice, nor goes back to an earlier one', () => {
    expect(stageOn('2026-12-10', { lastReminderStage: 'due_today' })).toBeNull()
    expect(stageOn('2026-12-10', { lastReminderStage: 'overdue_3' })).toBeNull()
  })

  it('when the job was down for days it sends ONE message, the one that is current', () => {
    // last was "3 days before"; the job missed the day before, the day itself and two more
    expect(stageOn('2026-12-12', { lastReminderStage: 'before_3' })).toBe('overdue_1')
    // nothing was ever sent and the invoice is already 5 days late
    expect(stageOn('2026-12-15')).toBe('overdue_3')
  })

  it('an invoice created close to its date starts from the stage that is current', () => {
    expect(stageOn('2026-12-09')).toBe('before_1') // never got "3 days before"
    expect(stageOn('2026-12-10')).toBe('due_today')
  })

  it('leaves alone an invoice forgotten for weeks: a person has to deal with that', () => {
    const lastDay = REMINDER_STAGES.at(-1)!.offset + CATCH_UP_DAYS // 21 days after the date
    expect(stageOn('2026-12-31')).toBe('overdue_14') // 21 days: still within the catch-up
    expect(stageOn('2027-01-01')).toBeNull() // 22 days
    expect(lastDay).toBe(21)
    expect(stageOn('2027-01-24')).toBeNull() // 45 days late
  })

  it('only invoices a parent can still pay are reminded', () => {
    for (const status of ['paid', 'canceled', 'failed', 'expired', 'upcoming']) {
      expect(stageOn('2026-12-10', { status })).toBeNull()
    }
    expect(stageOn('2026-12-11', { status: 'overdue' })).toBe('overdue_1')
  })

  it('an invoice with no payment link or no date cannot be reminded about', () => {
    expect(stageOn('2026-12-10', { paymentUrl: undefined })).toBeNull()
    expect(stageOn('2026-12-10', { paymentUrl: '' })).toBeNull()
    expect(stageOn('2026-12-10', { dueDate: '' })).toBeNull()
  })

  describe('a charge the center collects by hand (no payment link)', () => {
    const hand = (today: string, over: Record<string, unknown> = {}) =>
      stageOn(today, {
        paymentUrl: undefined,
        sourceType: 'monthly_tuition',
        amount: 5000,
        paidAmount: 0,
        ...over,
      })

    it('is reminded four times, each only on its own day', () => {
      expect(hand('2026-12-07')).toBeNull() // 3 days before: too early to bother
      expect(hand('2026-12-09')).toBe('before_1')
      expect(hand('2026-12-10')).toBe('due_today')
      expect(hand('2026-12-11')).toBeNull() // 1 day late: the parent just heard "today"
      expect(hand('2026-12-13')).toBe('overdue_3')
      expect(hand('2026-12-17')).toBe('overdue_7')
      expect(hand('2026-12-24')).toBeNull() // 14 days: a person takes over
    })

    it('is not told about an old date the day this starts: a late job sends nothing', () => {
      expect(hand('2026-12-14')).toBeNull()
      expect(hand('2026-12-20')).toBeNull()
      expect(hand('2027-02-01')).toBeNull()
    })

    it('never repeats a stage', () => {
      expect(hand('2026-12-10', { lastReminderStage: 'due_today' })).toBeNull()
    })

    it('stops when it is paid in full, but not when only a part is paid', () => {
      expect(hand('2026-12-10', { paidAmount: 5000 })).toBeNull()
      expect(hand('2026-12-10', { paidAmount: 2000 })).toBe('due_today')
    })

    it('needs a kind of charge a person collects: not a course, not one meant for online payment', () => {
      expect(hand('2026-12-10', { sourceType: 'course' })).toBeNull()
      expect(hand('2026-12-10', { sourceType: 'event_ticket' })).toBeNull()
      expect(hand('2026-12-10', { billingProfileId: 'bp1' })).toBeNull()
      expect(hand('2026-12-10', { providerPaymentId: 'fin1' })).toBeNull()
      expect(hand('2026-12-10', { sourceType: 'manual' })).toBe('due_today')
    })

    it('does not change the schedule of invoices with a link', () => {
      expect(stageOn('2026-12-07')).toBe('before_3')
      expect(stageOn('2026-12-11')).toBe('overdue_1')
      expect(stageOn('2026-12-24')).toBe('overdue_14')
    })
  })

  it('works across a month and a year end', () => {
    expect(stageOn('2026-12-29', { dueDate: '2026-12-31' })).toBe('before_3')
    expect(stageOn('2027-01-01', { dueDate: '2026-12-31' })).toBe('overdue_1')
  })

  it('knows the order of the stages', () => {
    expect(stageIndex(null)).toBe(-1)
    expect(stageIndex('before_3')).toBe(0)
    expect(stageIndex('overdue_14')).toBe(6)
    expect(stageIndex('nonsense')).toBe(-1)
  })
})

describe('the words for a charge paid at the center', () => {
  const inv = { amount: 3000, currency: 'KGS' as const, dueDate: '2026-12-10', description: '' }
  const say = (id: (typeof REMINDER_STAGES)[number]['id'], over = {}) =>
    reminderMessage(REMINDER_STAGES.find((s) => s.id === id)!, { ...inv, ...over }, false)

  it('never says "tap to pay": there is nothing to tap', () => {
    for (const s of ['before_1', 'due_today', 'overdue_3', 'overdue_7'] as const) {
      expect(say(s).body).not.toMatch(/Нажмите/)
    }
  })

  it('says where to pay, and how much is still owed', () => {
    expect(say('due_today').body).toMatch(/в центре/)
    expect(say('due_today').body.replace(/\s/g, ' ')).toContain('3 000 KGS')
  })

  it('names the child, so a parent with two can tell', () => {
    expect(say('before_1', { childName: 'Нурсултан' }).body).toMatch(/^Нурсултан\. /)
  })

  it('late ones invite a parent who already paid to tell the administrator', () => {
    expect(say('overdue_3').body).toMatch(/сообщите администратору/)
    expect(say('overdue_7').priority).toBe('high')
    expect(say('before_1').priority).toBe('normal')
  })

  it('uses the types the app already opens', () => {
    expect(say('due_today').type).toBe('invoice_due')
    expect(say('overdue_3').type).toBe('invoice_overdue')
  })
})

describe('the words of a reminder', () => {
  const inv = { amount: 5000, currency: 'KGS' as const, dueDate: '2026-12-10', description: '' }
  const say = (id: (typeof REMINDER_STAGES)[number]['id'], over = {}) =>
    reminderMessage(REMINDER_STAGES.find((s) => s.id === id)!, { ...inv, ...over })

  it('before the date it is calm, on and after it is urgent', () => {
    expect(say('before_3').priority).toBe('normal')
    expect(say('before_1').priority).toBe('normal')
    expect(say('due_today').priority).toBe('high')
    expect(say('overdue_7').priority).toBe('high')
  })

  it('uses the notification types the app already opens', () => {
    expect(say('before_3').type).toBe('invoice_due')
    expect(say('due_today').type).toBe('invoice_due')
    expect(say('overdue_1').type).toBe('invoice_overdue')
    expect(say('overdue_14').type).toBe('invoice_overdue')
  })

  it('says how much, and when it is due, in the way people read dates here', () => {
    const body = say('before_3').body
    expect(body).toContain('10.12.2026')
    expect(body.replace(/\s/g, ' ')).toContain('5 000 KGS')
  })

  it('says which invoice it is, so a parent with two children can tell', () => {
    expect(say('overdue_1', { description: 'Ежемесячный платёж — декабрь 2026' }).body).toMatch(
      /^Ежемесячный платёж — декабрь 2026\. /
    )
  })

  it('does not paste a very long description into a push', () => {
    expect(say('overdue_1', { description: 'x'.repeat(200) }).body).not.toContain('xxxx')
  })

  it('the last one points to the center instead of threatening', () => {
    const last = say('overdue_14')
    expect(last.title).toMatch(/Последнее/)
    expect(last.body).toMatch(/свяжитесь с центром/)
  })
})
