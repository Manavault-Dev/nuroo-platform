import { FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { clsx } from 'clsx'
import { FieldError, inputClass, LABEL, PRIMARY_BUTTON, Steps } from '@/components/b2b/auth/parts'
import { DAYS, type Hours, type HoursError } from '@/lib/b2b/onboarding'
import { HINT, Switch, TEXT_BUTTON, TITLE } from './ui'

interface Props {
  hours: Hours
  onChange: (patch: Partial<Hours>) => void
  error: HoursError | null
  busy: boolean
  onSubmit: () => void
  onBack: () => void
  onLater: () => void
}

export function HoursStep(props: Props) {
  const { hours, onChange, error, busy, onSubmit, onBack, onLater } = props
  const t = useTranslations('b2b.onboarding')

  const time = (
    id: 'start' | 'end' | 'breakStart' | 'breakEnd',
    label: string,
    invalid: boolean
  ) => (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type="time"
        value={hours[id]}
        onChange={(e) => onChange({ [id]: e.target.value })}
        className={inputClass(invalid)}
        aria-invalid={invalid || undefined}
      />
    </div>
  )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }

  return (
    <form onSubmit={submit} noValidate>
      <Steps current={2} total={3} label={t('step', { n: 2, total: 3 })} />
      <h1 className={TITLE}>{t('hoursTitle')}</h1>
      <p className={HINT}>{t('hoursText')}</p>

      <div className="mt-5 space-y-4">
        <fieldset>
          <legend className={LABEL}>{t('workDays')}</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {DAYS.map((day) => {
              const on = hours.days.includes(day)
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    onChange({
                      days: on ? hours.days.filter((d) => d !== day) : [...hours.days, day],
                    })
                  }
                  className={clsx(
                    'min-h-[44px] rounded-xl border text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b] focus-visible:ring-offset-2',
                    on ? 'border-[#35695b] bg-[#35695b] text-white' : 'border-[#e2e2dd] bg-white'
                  )}
                >
                  {t(`day_${day}`)}
                </button>
              )
            })}
          </div>
          <FieldError id="days-error">{error === 'days' && t('errorDays')}</FieldError>
        </fieldset>

        <div>
          <div className="grid grid-cols-2 gap-3">
            {time('start', t('from'), false)}
            {time('end', t('to'), error === 'end')}
          </div>
          <FieldError id="end-error">{error === 'end' && t('errorEnd')}</FieldError>
        </div>

        <Switch
          checked={hours.hasBreak}
          onChange={(hasBreak) => onChange({ hasBreak })}
          label={t('breakLabel')}
        />
        {hours.hasBreak && (
          <div>
            <div className="grid grid-cols-2 gap-3">
              {time('breakStart', t('breakFrom'), error === 'break')}
              {time('breakEnd', t('breakTo'), error === 'break')}
            </div>
            <FieldError id="break-error">{error === 'break' && t('errorBreak')}</FieldError>
          </div>
        )}

        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? t('saving') : t('next')}
        </button>
      </div>

      <div className="mt-2 flex justify-center gap-6">
        <button type="button" disabled={busy} onClick={onBack} className={TEXT_BUTTON}>
          {t('back')}
        </button>
        <button type="button" disabled={busy} onClick={onLater} className={TEXT_BUTTON}>
          {t('later')}
        </button>
      </div>
    </form>
  )
}
