import { FormEvent, useState } from 'react'
import { useTranslations } from 'next-intl'
import { inputClass, LABEL, PRIMARY_BUTTON } from '@/components/b2b/auth/parts'
import { HINT, TEXT_BUTTON, TITLE } from './ui'

export function InviteStep({
  busy,
  onJoin,
  onBack,
}: {
  busy: boolean
  onJoin: (code: string) => void
  onBack: () => void
}) {
  const t = useTranslations('b2b.onboarding')
  const [code, setCode] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (code.trim()) onJoin(code.trim())
  }

  return (
    <form onSubmit={submit}>
      <h1 className={TITLE}>{t('inviteTitle')}</h1>
      <p className={HINT}>{t('inviteText')}</p>
      <label htmlFor="inviteCode" className={`mt-5 ${LABEL}`}>
        {t('inviteCode')}
      </label>
      <input
        id="inviteCode"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        className={`${inputClass()} text-center font-mono uppercase tracking-widest`}
      />
      <button type="submit" disabled={busy || !code.trim()} className={`mt-4 ${PRIMARY_BUTTON}`}>
        {busy ? t('saving') : t('join')}
      </button>
      <p className="mt-2 text-center">
        <button type="button" onClick={onBack} className={TEXT_BUTTON}>
          {t('noInvite')}
        </button>
      </p>
    </form>
  )
}
