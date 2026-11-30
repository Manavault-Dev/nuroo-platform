import { describe, it, expect } from 'vitest'
import { diffIntake } from '../intakeHistory.js'

describe('what a save changes', () => {
  it('lists each changed answer with what it was and what it became', () => {
    const changes = diffIntake(
      { mainConcerns: 'Не говорит', walkedAt: '12 мес' },
      { mainConcerns: 'Не говорит, плохо спит', walkedAt: '12 мес', firstWordsAt: '2 года' }
    )

    expect(changes).toEqual({
      mainConcerns: { from: 'Не говорит', to: 'Не говорит, плохо спит' },
      firstWordsAt: { from: null, to: '2 года' },
    })
  })

  it('says nothing about an answer that ends up the same', () => {
    expect(diffIntake({ homeAddress: 'Бишкек' }, { homeAddress: '  Бишкек ' })).toEqual({})
  })

  it('treats missing, empty and an empty list as the same "not answered"', () => {
    expect(
      diffIntake(
        { healthConditionsOther: undefined, speechFeatures: [] },
        {
          healthConditionsOther: '',
          speechFeatures: [],
        }
      )
    ).toEqual({})
    expect(diffIntake({ homeAddress: '' }, { homeAddress: null as never })).toEqual({})
  })

  it('compares lists without caring about their order', () => {
    expect(
      diffIntake({ speechFeatures: ['stutter', 'nasal'] }, { speechFeatures: ['nasal', 'stutter'] })
    ).toEqual({})
    expect(
      diffIntake({ speechFeatures: ['stutter'] }, { speechFeatures: ['stutter', 'nasal'] })
    ).toEqual({ speechFeatures: { from: ['stutter'], to: ['nasal', 'stutter'] } })
  })

  it('keeps false and 0 as answers, not as "empty"', () => {
    expect(
      diffIntake({ toneIssues: true, daysInHospital: 5 }, { toneIssues: false, daysInHospital: 0 })
    ).toEqual({
      toneIssues: { from: true, to: false },
      daysInHospital: { from: 5, to: 0 },
    })
    expect(diffIntake({}, { toneIssues: false })).toEqual({ toneIssues: { from: null, to: false } })
  })

  it('does not count the details of the save itself as changes', () => {
    expect(
      diffIntake(
        {},
        { submitted: true, infoSource: 'parent_words', sourceNote: 'по телефону', updatedAt: 'x' }
      )
    ).toEqual({})
  })

  it('cuts a very long text in the log, not in the answer', () => {
    const long = 'я'.repeat(900)
    const changes = diffIntake({}, { additionalInfo: long })
    expect((changes.additionalInfo.to as string).length).toBe(501)
  })

  it('ignores a field that was not sent', () => {
    expect(diffIntake({ homeAddress: 'Бишкек' }, { walkedAt: undefined })).toEqual({})
  })
})
