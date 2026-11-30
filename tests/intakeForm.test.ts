import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import {
  INTAKE_FIELDS,
  INTAKE_SECTIONS,
  changeCount,
  draftFrom,
  overLimit,
  patchFrom,
} from '@/lib/b2b/intakeForm'

const detail = (lang: string) =>
  JSON.parse(readFileSync(`messages/${lang}.json`, 'utf8')).b2b.pages.childDetail
const messages = (lang: string) =>
  detail(lang).intake as Record<string, unknown> & { options: Record<string, string> }

describe('the questions', () => {
  it('asks each question once', () => {
    const keys = INTAKE_FIELDS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('has words for every section, question and option in every language', () => {
    for (const lang of ['ru', 'en', 'ky']) {
      const m = messages(lang)
      for (const section of INTAKE_SECTIONS)
        expect(m[section.title], `${lang} ${section.title}`).toBeTruthy()
      for (const field of INTAKE_FIELDS) {
        expect(m[field.label], `${lang} ${field.label}`).toBeTruthy()
        for (const option of field.options ?? []) {
          const word =
            field.optionsFrom === 'relationship'
              ? detail(lang)[`relationship${option[0].toUpperCase()}${option.slice(1)}`]
              : m.options[option]
          expect(word, `${lang} option ${option}`).toBeTruthy()
        }
      }
    }
  })

  it('knows the question types the server stores', () => {
    const kinds = Object.fromEntries(INTAKE_FIELDS.map((f) => [f.key, f.kind]))
    expect(kinds.mainConcerns).toBe('longtext')
    expect(kinds.toneIssues).toBe('bool')
    expect(kinds.gestationWeeks).toBe('int')
    expect(kinds.eyeContact).toBe('enum')
    expect(kinds.speechFeatures).toBe('multi')
  })
})

describe('the editor words', () => {
  it('exist in every language, the same set', () => {
    const keys = (lang: string) => Object.keys(detail(lang).intakeEditor).sort()
    expect(keys('en')).toEqual(keys('ru'))
    expect(keys('ky')).toEqual(keys('ru'))
    for (const lang of ['ru', 'en', 'ky']) {
      for (const source of ['parent_words', 'documents', 'specialist_observation']) {
        expect(detail(lang).intakeEditor.sources[source], `${lang} ${source}`).toBeTruthy()
      }
    }
  })
})

describe('what a save sends', () => {
  const saved = {
    mainConcerns: 'Не говорит',
    walkedAt: '12 мес',
    toneIssues: true,
    speechFeatures: ['stutter'],
  }

  it('is only what the specialist touched', () => {
    const draft = {
      ...draftFrom(saved),
      mainConcerns: 'Не говорит, плохо спит',
      firstWordsAt: '2 года',
    }
    expect(patchFrom(saved, draft)).toEqual({
      mainConcerns: 'Не говорит, плохо спит',
      firstWordsAt: '2 года',
    })
  })

  it('is nothing when nothing changed', () => {
    expect(patchFrom(saved, draftFrom(saved))).toEqual({})
    expect(changeCount(saved, draftFrom(saved))).toBe(0)
  })

  it('does not count spaces or an emptied empty answer as a change', () => {
    expect(patchFrom(saved, { ...draftFrom(saved), walkedAt: ' 12 мес ' })).toEqual({})
    expect(patchFrom({}, { homeAddress: '', speechFeatures: [] })).toEqual({})
  })

  it('lets an answer be cleared on purpose', () => {
    expect(patchFrom(saved, { ...draftFrom(saved), walkedAt: '' })).toEqual({ walkedAt: '' })
    expect(patchFrom(saved, { ...draftFrom(saved), speechFeatures: [] })).toEqual({
      speechFeatures: [],
    })
  })

  it('sends a list as it now is, in any order', () => {
    expect(patchFrom(saved, { ...draftFrom(saved), speechFeatures: ['nasal', 'stutter'] })).toEqual(
      { speechFeatures: ['nasal', 'stutter'] }
    )
    expect(patchFrom({ speechFeatures: ['a', 'b'] }, { speechFeatures: ['b', 'a'] })).toEqual({})
  })

  it('keeps a "no" answer, and does not try to take a yes/no back to unanswered', () => {
    expect(patchFrom({}, { toneIssues: false })).toEqual({ toneIssues: false })
    expect(patchFrom({ toneIssues: true }, {})).toEqual({})
  })

  it('reads numbers, and drops what is not a whole number', () => {
    expect(patchFrom({}, { gestationWeeks: '38' as unknown as number })).toEqual({
      gestationWeeks: 38,
    })
    expect(patchFrom({}, { gestationWeeks: 'много' as unknown as number })).toEqual({})
    expect(patchFrom({}, { daysInHospital: 0 })).toEqual({ daysInHospital: 0 })
  })

  it('works for a questionnaire nobody has started', () => {
    expect(patchFrom(null, { mainConcerns: 'Не говорит' })).toEqual({ mainConcerns: 'Не говорит' })
  })

  it('stops an answer that is longer than the server accepts', () => {
    expect(overLimit({ walkedAt: 'x'.repeat(21), mainConcerns: 'ok' })).toEqual(['walkedAt'])
    expect(overLimit({ mainConcerns: 'x'.repeat(2001) })).toEqual(['mainConcerns'])
    expect(overLimit({})).toEqual([])
  })
})
