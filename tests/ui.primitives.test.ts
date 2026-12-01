import { describe, expect, it } from 'vitest'
import { buttonClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui/styles'
import {
  inputClass,
  labelClass,
  selectClass,
  textareaClass,
  themedInputClass,
} from '@/components/ui/styles'

describe('shared buttons', () => {
  it('a footer button is taller and shares its row', () => {
    expect(buttonClass('primary', true)).toContain('min-h-[48px]')
    expect(buttonClass('primary', true)).toContain('flex-1')
    expect(buttonClass('primary')).not.toContain('flex-1')
  })

  it('each variant keeps its own look', () => {
    expect(buttonClass('primary')).toBe(primaryButtonClass)
    expect(buttonClass('secondary')).toBe(secondaryButtonClass)
    expect(buttonClass('danger')).toContain('bg-rose-500')
    expect(buttonClass('soft')).toContain('bg-gray-100')
  })

  it('every variant is a big, rounded, easy to hit button', () => {
    for (const variant of ['primary', 'secondary', 'soft', 'danger'] as const) {
      expect(buttonClass(variant)).toContain('min-h-[44px]')
      expect(buttonClass(variant)).toContain('rounded-2xl')
    }
  })
})

describe('shared form controls', () => {
  it('all controls share one base', () => {
    for (const cls of [textareaClass, selectClass, themedInputClass]) {
      expect(cls.startsWith(inputClass)).toBe(true)
    }
  })

  it('a text area does not resize, a list has a white ground, the themed one follows dark mode', () => {
    expect(textareaClass).toContain('resize-none')
    expect(selectClass).toContain('bg-white')
    expect(themedInputClass).toContain('dark:bg-gray-800')
    expect(inputClass).not.toContain('dark:')
  })

  it('labels are bold and sit close to the control', () => {
    expect(labelClass).toContain('font-semibold')
    expect(labelClass).toContain('mb-1.5')
  })
})
