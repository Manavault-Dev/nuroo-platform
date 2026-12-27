import { clsx } from 'clsx'
import { Building, Users } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { SignupKind } from '@/lib/b2b/signupKind'
import { PRIMARY_BUTTON, Steps } from './parts'

const KINDS = [
  { kind: 'specialist', key: 'specialist', icon: Users },
  { kind: 'development_center', key: 'centre', icon: Building },
] as const

/** The first step of registration: one specialist, or a centre with a team. */
export function KindStep({
  kind,
  onSelect,
  onContinue,
  onInvite,
}: {
  kind: SignupKind | null
  onSelect: (kind: SignupKind) => void
  onContinue: () => void
  onInvite: () => void
}) {
  const t = useTranslations('b2b.register')

  return (
    <div>
      <Steps current={1} total={2} label={t('step', { n: 1, total: 2 })} />
      <h1 className="text-2xl font-semibold">{t('kindTitle')}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-[#6b736f]">{t('kindText')}</p>

      <fieldset className="mt-5 space-y-3">
        <legend className="sr-only">{t('kindTitle')}</legend>
        {KINDS.map(({ kind: value, key, icon: Icon }) => {
          const selected = kind === value
          return (
            <label
              key={value}
              className={clsx(
                'flex cursor-pointer items-center gap-4 rounded-3xl border p-4 focus-within:ring-2 focus-within:ring-[#35695b]',
                selected ? 'border-[#35695b] bg-[#e4efeb]' : 'border-[#e2e2dd] bg-white'
              )}
            >
              <input
                type="radio"
                name="kind"
                value={value}
                checked={selected}
                onChange={() => onSelect(value)}
                className="sr-only"
              />
              <span
                className={clsx(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl',
                  selected ? 'bg-white' : 'bg-[#ecede9]'
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`${key}Title`)}</span>
                <span className="mt-0.5 block text-sm text-[#6b736f]">{t(`${key}Text`)}</span>
              </span>
              <span
                aria-hidden="true"
                className={clsx(
                  'h-[18px] w-[18px] shrink-0 rounded-full border',
                  selected ? 'border-[5px] border-[#35695b]' : 'border-[#cfcfc8]'
                )}
              />
            </label>
          )
        })}
      </fieldset>

      <button
        type="button"
        disabled={!kind}
        onClick={onContinue}
        className={`mt-4 ${PRIMARY_BUTTON}`}
      >
        {t('continue')}
      </button>
      <p className="mt-4 text-center text-sm text-[#6b736f]">{t('freeNote')}</p>
      <p className="mt-2 text-center">
        <button
          type="button"
          onClick={onInvite}
          className="min-h-[40px] text-sm font-semibold text-[#35695b] hover:underline"
        >
          {t('haveInvite')}
        </button>
      </p>
    </div>
  )
}
